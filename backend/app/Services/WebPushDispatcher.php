<?php

namespace App\Services;

use App\Models\WebPushDevice;
use App\Models\WebPushSchedule;
use Carbon\Carbon;
use DateTimeZone;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;
use Throwable;

class WebPushDispatcher
{
    public function dispatchDue(): int
    {
        $vapid = config('services.webpush.vapid');
        if (empty($vapid['public_key']) || empty($vapid['private_key']) || empty($vapid['subject'])) {
            throw new \RuntimeException('Web Push VAPID configuration is incomplete.');
        }

        $webPush = new WebPush([
            'VAPID' => [
                'subject' => $vapid['subject'],
                'publicKey' => $vapid['public_key'],
                'privateKey' => $vapid['private_key'],
            ],
        ], [
            'TTL' => 300,
            'urgency' => 'high',
        ]);
        $webPush->setReuseVAPIDHeaders(true);

        $sent = 0;
        $due = WebPushSchedule::query()
            ->with('device')
            ->whereNull('sent_at')
            ->whereNull('failed_at')
            ->where('scheduled_at', '<=', now())
            ->orderBy('scheduled_at')
            ->limit(100)
            ->get();

        foreach ($due as $schedule) {
            if (!$schedule->device) {
                $schedule->delete();
                continue;
            }

            if ($schedule->scheduled_at->lt(now()->subMinutes(10))) {
                $this->recordFailure($schedule, 'Alarm expired before the push service could deliver it.', true);
                continue;
            }

            try {
                $report = $webPush->sendOneNotification(
                    Subscription::create([
                        'endpoint' => $schedule->device->endpoint,
                        'keys' => [
                            'p256dh' => $schedule->device->p256dh,
                            'auth' => $schedule->device->auth_token,
                        ],
                    ]),
                    json_encode([
                        'title' => $schedule->title,
                        'body' => $schedule->body ?? '',
                        'tag' => $schedule->event_key,
                        'url' => '/',
                    ], JSON_THROW_ON_ERROR),
                );

                if ($report->isSuccess()) {
                    if ($schedule->repeat_daily) {
                        $this->advanceDailySchedule($schedule);
                    } else {
                        $schedule->delete();
                    }
                    $sent++;
                    continue;
                }

                if ($report->isSubscriptionExpired()) {
                    Log::info('Removing expired Smart Day web push subscription.', [
                        'device_id' => $schedule->device->id,
                        'reason' => $report->getReason(),
                    ]);
                    $schedule->device->delete();
                    continue;
                }

                $this->recordFailure($schedule, $report->getReason());
            } catch (Throwable $error) {
                $this->recordFailure($schedule, $error->getMessage());
            }
        }

        return $sent;
    }

    private function recordFailure(WebPushSchedule $schedule, string $reason, bool $expired = false): void
    {
        Log::warning('Smart Day web push delivery failed.', [
            'schedule_id' => $schedule->id,
            'reason' => $reason,
        ]);

        if ($expired && $schedule->repeat_daily) {
            $this->advanceDailySchedule($schedule);
            return;
        }

        if ($expired) {
            $schedule->delete();
            return;
        }

        $schedule->attempts++;
        $schedule->last_error = mb_substr($reason, 0, 2000);
        if ($schedule->attempts >= 10) {
            if ($schedule->repeat_daily) {
                $this->advanceDailySchedule($schedule);
                return;
            }
            $schedule->failed_at = now();
        }
        $schedule->save();
    }

    private function advanceDailySchedule(WebPushSchedule $schedule): void
    {
        $timeZone = new DateTimeZone($schedule->time_zone ?: 'UTC');
        $now = now($timeZone);
        $localScheduledAt = $schedule->scheduled_at->copy()->setTimezone($timeZone);
        $clock = $schedule->scheduled_time ?: $localScheduledAt->format('H:i');
        $nextDate = $localScheduledAt->copy()->addDay()->toDateString();
        $next = Carbon::createFromFormat('!Y-m-d H:i', "{$nextDate} {$clock}", $timeZone);
        if (!$next) {
            throw new \RuntimeException('Could not calculate the next local daily alarm time.');
        }

        while ($next->lessThanOrEqualTo($now)) {
            $nextDate = $next->copy()->addDay()->toDateString();
            $next = Carbon::createFromFormat('!Y-m-d H:i', "{$nextDate} {$clock}", $timeZone);
            if (!$next) {
                throw new \RuntimeException('Could not calculate the next local daily alarm time.');
            }
        }

        $schedule->scheduled_at = $next->setTimezone('UTC');
        $schedule->attempts = 0;
        $schedule->last_error = null;
        $schedule->save();
    }
}
