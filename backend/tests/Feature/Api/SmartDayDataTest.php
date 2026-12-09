<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Tests\TestCase;

class SmartDayDataTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_authenticated_user_can_save_and_load_their_app_data(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('test')->plainTextToken;
        $data = $this->validData();

        $this->withToken($token)
            ->putJson('/api/v1/smartday-data', ['data' => $data])
            ->assertOk()
            ->assertJsonPath('data.tasks.0.id', 'task-1')
            ->assertJsonPath('data.tasks.0.description', 'A saved description')
            ->assertJsonPath('data.settings.theme', 'dark');

        $this->withToken($token)
            ->getJson('/api/v1/smartday-data')
            ->assertOk()
            ->assertJsonPath('data.tasks.0.title', 'Plan the day')
            ->assertJsonPath('data.tasks.0.startTime', '09:00');
    }

    public function test_saved_data_is_private_to_its_owner(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $ownerToken = $owner->createToken('owner')->plainTextToken;
        $otherToken = $otherUser->createToken('other')->plainTextToken;

        $this->withToken($ownerToken)->putJson('/api/v1/smartday-data', [
            'data' => $this->validData(),
        ])->assertOk();

        Auth::forgetGuards();
        $this->withToken($otherToken)
            ->getJson('/api/v1/smartday-data')
            ->assertOk()
            ->assertJsonPath('data', null);
    }

    public function test_app_data_requires_expected_collections_and_task_fields(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/smartday-data', [
                'data' => array_merge($this->validData(), [
                    'tasks' => [['title' => 'Missing identifier']],
                ]),
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['data.tasks.0.id']);
    }

    public function test_a_user_can_delete_only_their_own_saved_app_data(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $otherUser->smartDayData()->create(['data' => $this->validData()]);
        $token = $user->createToken('test')->plainTextToken;
        $this->withToken($token)->putJson('/api/v1/smartday-data', [
            'data' => $this->validData(),
        ])->assertOk();

        $this->withToken($token)->deleteJson('/api/v1/smartday-data')->assertOk();
        $this->assertDatabaseMissing('smart_day_data', ['user_id' => $user->id]);
        $this->assertDatabaseHas('smart_day_data', ['user_id' => $otherUser->id]);
    }

    private function validData(): array
    {
        return [
            'settings' => ['theme' => 'dark'],
            'tasks' => [[
                'id' => 'task-1',
                'title' => 'Plan the day',
                'description' => 'A saved description',
                'startTime' => '09:00',
            ]],
            'habits' => [],
            'routines' => [],
            'reminders' => [],
            'alarms' => [],
            'focusSessions' => [],
            'categories' => [],
            'projects' => [],
            'handledAlerts' => [],
        ];
    }
}
