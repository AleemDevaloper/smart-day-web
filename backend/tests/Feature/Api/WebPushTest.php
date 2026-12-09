<?php

namespace Tests\Feature\Api;

use App\Models\WebPushDevice;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WebPushTest extends TestCase
{
    use RefreshDatabase;

    public function test_vapid_public_key_is_available_only_when_push_is_configured(): void
    {
        $this->getJson('/api/v1/push/vapid-public-key')
            ->assertServiceUnavailable()
            ->assertJsonPath('message', 'Background notifications are not configured on the server.');

        config()->set('services.webpush.vapid', [
            'subject' => 'mailto:admin@smartday.app',
            'public_key' => 'public-test-key',
            'private_key' => 'private-test-key',
        ]);

        $this->getJson('/api/v1/push/vapid-public-key')
            ->assertOk()
            ->assertJsonPath('publicKey', 'public-test-key');
    }

    public function test_a_browser_can_sync_alarm_schedules_and_unsubscribe(): void
    {
        $deviceToken = str_repeat('a', 64);
        $payload = $this->validPayload($deviceToken);

        $this->postJson('/api/v1/push/sync', $payload)
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('scheduled', 1);

        $device = WebPushDevice::query()->firstOrFail();
        $this->assertDatabaseHas('web_push_schedules', [
            'web_push_device_id' => $device->id,
            'event_key' => 'alarm:daily',
            'repeat_daily' => 1,
            'time_zone' => 'America/Los_Angeles',
            'scheduled_time' => '07:30',
        ]);

        $emptySchedule = $payload;
        $emptySchedule['schedule'] = [];
        $this->postJson('/api/v1/push/sync', $emptySchedule)
            ->assertOk()
            ->assertJsonPath('scheduled', 0);
        $this->assertDatabaseCount('web_push_schedules', 0);

        $this->postJson('/api/v1/push/unsubscribe', ['deviceToken' => $deviceToken])
            ->assertOk()
            ->assertJsonPath('ok', true);

        $this->assertDatabaseMissing('web_push_devices', ['id' => $device->id]);
        $this->assertDatabaseCount('web_push_schedules', 0);
    }

    public function test_sync_rejects_untrusted_endpoints_and_out_of_range_alarm_times(): void
    {
        $payload = $this->validPayload(str_repeat('b', 64));
        $payload['subscription']['endpoint'] = 'https://localhost/push';

        $this->postJson('/api/v1/push/sync', $payload)
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The browser push endpoint is not supported.');

        $payload = $this->validPayload(str_repeat('b', 64));
        $payload['schedule'][0]['at'] = now()->addDays(91)->getTimestamp() * 1000;

        $this->postJson('/api/v1/push/sync', $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['schedule.0.at']);
    }

    private function validPayload(string $deviceToken): array
    {
        return [
            'deviceToken' => $deviceToken,
            'subscription' => [
                'endpoint' => 'https://fcm.googleapis.com/fcm/send/test-endpoint',
                'keys' => ['p256dh' => 'test-public-key', 'auth' => 'test-auth-key'],
            ],
            'schedule' => [[
                'id' => 'alarm:daily',
                'title' => 'Morning alarm',
                'body' => 'It is time to wake up.',
                'at' => (now()->addHour()->getTimestamp() * 1000),
                'repeatDaily' => true,
                'clock' => '07:30',
                'timeZone' => 'America/Los_Angeles',
            ]],
        ];
    }
}
