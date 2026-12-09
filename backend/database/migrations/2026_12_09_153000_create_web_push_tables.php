<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('web_push_devices', function (Blueprint $table) {
            $table->id();
            $table->char('device_token_hash', 64)->unique();
            $table->char('endpoint_hash', 64)->unique();
            $table->text('endpoint');
            $table->string('p256dh', 255);
            $table->string('auth_token', 255);
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamps();
        });

        Schema::create('web_push_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('web_push_device_id')->constrained()->cascadeOnDelete();
            $table->string('event_key', 180);
            $table->string('title', 120);
            $table->string('body', 240)->nullable();
            $table->timestamp('scheduled_at');
            $table->boolean('repeat_daily')->default(false);
            $table->string('time_zone', 64)->nullable();
            $table->char('scheduled_time', 5)->nullable();
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('failed_at')->nullable();
            $table->text('last_error')->nullable();
            $table->timestamps();

            $table->unique(['web_push_device_id', 'event_key']);
            $table->index(['scheduled_at', 'sent_at', 'failed_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('web_push_schedules');
        Schema::dropIfExists('web_push_devices');
    }
};
