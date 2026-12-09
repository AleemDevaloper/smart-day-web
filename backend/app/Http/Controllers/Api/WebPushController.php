<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WebPushDevice;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class WebPushController extends Controller
{
    public function publicKey(): JsonResponse
    {
        $vapid = config('services.webpush.vapid');
        if (empty($vapid['public_key']) || empty($vapid['private_key']) || empty($vapid['subject'])) {
            return response()->json(['message' => 'Background notifications are not configured on the server.'], 503);
        }

        return response()->json(['publicKey' => $vapid['public_key']]);
    }

    public function sync(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'deviceToken' => ['required', 'string', 'regex:/^[a-f0-9]{64}$/i'],
            'subscription' => ['required', 'array'],
            'subscription.endpoint' => ['required', 'string', 'max:2048'],
            'subscription.keys' => ['required', 'array'],
            'subscription.keys.p256dh' => ['required', 'string', 'max:255'],
            'subscription.keys.auth' => ['required', 'string', 'max:255'],
            'schedule' => ['present', 'array', 'max:500'],
            'schedule.*.id' => ['required', 'string', 'max:180', 'regex:/^[A-Za-z0-9:_-]+$/'],
            'schedule.*.title' => ['required', 'string', 'max:120'],
            'schedule.*.body' => ['nullable', 'string', 'max:240'],
            'schedule.*.at' => ['required', 'integer', 'min:0'],
            'schedule.*.repeatDaily' => ['sometimes', 'boolean'],
            'schedule.*.clock' => ['nullable', 'date_format:H:i'],
            'schedule.*.timeZone' => ['nullable', 'timezone'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'The background alarm schedule is invalid.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $validated = $validator->validated();
        if (!$this->isTrustedPushEndpoint($validated['subscription']['endpoint'])) {
            return response()->json(['message' => 'The browser push endpoint is not supported.'], 422);
        }

        $nowMilliseconds = (int) floor(microtime(true) * 1000);
        $latestMilliseconds = now()->addDays(90)->getTimestamp() * 1000;
        foreach ($validated['schedule'] as $index => $event) {
            if ($event['at'] < $nowMilliseconds - 60_000 || $event['at'] > $latestMilliseconds) {
                return response()->json([
                    'message' => 'Alarm times must be current or within the next 90 days.',
                    'errors' => ["schedule.$index.at" => ['The alarm time is outside the supported range.']],
                ], 422);
            }
            if (!empty($event['repeatDaily']) && (empty($event['timeZone']) || empty($event['clock']))) {
                return response()->json([
                    'message' => 'A local time and time zone are required for daily alarms.',
                    'errors' => ["schedule.$index.timeZone" => ['Choose a valid time and time zone for repeating alarms.']],
                ], 422);
            }
        }

        $deviceTokenHash = hash('sha256', $validated['deviceToken']);
        $endpoint = $validated['subscription']['endpoint'];
        $endpointHash = hash('sha256', $endpoint);

        $device = DB::transaction(function () use ($validated, $deviceTokenHash, $endpoint, $endpointHash): WebPushDevice {
            WebPushDevice::query()
                ->where('endpoint_hash', $endpointHash)
                ->where('device_token_hash', '!=', $deviceTokenHash)
                ->delete();

            $device = WebPushDevice::query()->firstOrNew(['device_token_hash' => $deviceTokenHash]);
            $device->fill([
                'endpoint_hash' => $endpointHash,
                'endpoint' => $endpoint,
                'p256dh' => $validated['subscription']['keys']['p256dh'],
                'auth_token' => $validated['subscription']['keys']['auth'],
                'last_seen_at' => now(),
            ]);
            $device->save();

            $eventKeys = [];
            foreach ($validated['schedule'] as $event) {
                $eventKeys[] = $event['id'];
                $device->schedules()->updateOrCreate(
                    ['event_key' => $event['id']],
                    [
                        'title' => $event['title'],
                        'body' => $event['body'] ?? null,
                        'scheduled_at' => Carbon::createFromTimestampMs((int) $event['at'], 'UTC'),
                        'repeat_daily' => (bool) ($event['repeatDaily'] ?? false),
                        'time_zone' => $event['timeZone'] ?? null,
                        'scheduled_time' => $event['clock'] ?? null,
                        'attempts' => 0,
                        'sent_at' => null,
                        'failed_at' => null,
                        'last_error' => null,
                    ],
                );
            }

            $staleSchedules = $device->schedules();
            if ($eventKeys) {
                $staleSchedules->whereNotIn('event_key', $eventKeys);
            }
            $staleSchedules->delete();

            return $device;
        });

        return response()->json([
            'ok' => true,
            'scheduled' => count($validated['schedule']),
            'lastSyncedAt' => $device->last_seen_at?->toIso8601String(),
        ]);
    }

    public function unsubscribe(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'deviceToken' => ['required', 'string', 'regex:/^[a-f0-9]{64}$/i'],
        ]);

        WebPushDevice::query()
            ->where('device_token_hash', hash('sha256', $validated['deviceToken']))
            ->delete();

        return response()->json(['ok' => true]);
    }

    private function isTrustedPushEndpoint(string $endpoint): bool
    {
        $parts = parse_url($endpoint);
        if (!is_array($parts) || ($parts['scheme'] ?? null) !== 'https' || isset($parts['user']) || isset($parts['pass'])) {
            return false;
        }

        $host = strtolower($parts['host'] ?? '');
        if (($parts['port'] ?? 443) !== 443) {
            return false;
        }

        return $host === 'fcm.googleapis.com'
            || $host === 'push.apple.com'
            || str_ends_with($host, '.push.apple.com')
            || str_ends_with($host, '.push.services.mozilla.com')
            || str_ends_with($host, '.notify.windows.com');
    }
}
