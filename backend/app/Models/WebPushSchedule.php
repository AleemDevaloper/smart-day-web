<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WebPushSchedule extends Model
{
    protected $fillable = [
        'web_push_device_id',
        'event_key',
        'title',
        'body',
        'scheduled_at',
        'repeat_daily',
        'time_zone',
        'scheduled_time',
        'attempts',
        'sent_at',
        'failed_at',
        'last_error',
    ];

    protected function casts(): array
    {
        return [
            'scheduled_at' => 'datetime',
            'repeat_daily' => 'boolean',
            'attempts' => 'integer',
            'sent_at' => 'datetime',
            'failed_at' => 'datetime',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(WebPushDevice::class, 'web_push_device_id');
    }
}
