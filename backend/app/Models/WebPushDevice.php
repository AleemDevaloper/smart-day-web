<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WebPushDevice extends Model
{
    protected $fillable = [
        'device_token_hash',
        'endpoint_hash',
        'endpoint',
        'p256dh',
        'auth_token',
        'last_seen_at',
    ];

    protected function casts(): array
    {
        return ['last_seen_at' => 'datetime'];
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(WebPushSchedule::class);
    }
}
