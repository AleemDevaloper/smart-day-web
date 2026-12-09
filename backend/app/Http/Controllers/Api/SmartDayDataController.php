<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SmartDayDataController extends Controller
{
    private const MAX_PAYLOAD_BYTES = 2_000_000;

    public function show(Request $request): JsonResponse
    {
        $saved = $request->user()->smartDayData;

        return response()->json([
            'data' => $saved?->data,
            'updatedAt' => $saved?->updated_at?->toISOString(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'data' => ['required', 'array'],
            'data.settings' => ['present', 'array'],
            'data.tasks' => ['present', 'array', 'max:2000'],
            'data.habits' => ['present', 'array', 'max:500'],
            'data.routines' => ['present', 'array', 'max:500'],
            'data.reminders' => ['present', 'array', 'max:2000'],
            'data.alarms' => ['present', 'array', 'max:500'],
            'data.focusSessions' => ['present', 'array', 'max:5000'],
            'data.categories' => ['present', 'array', 'max:500'],
            'data.projects' => ['present', 'array', 'max:1000'],
            'data.handledAlerts' => ['present', 'array', 'max:1000'],
            'data.tasks.*' => ['required', 'array'],
            'data.tasks.*.id' => ['required', 'string', 'max:100'],
            'data.tasks.*.title' => ['required', 'string', 'max:200'],
            'data.habits.*' => ['required', 'array'],
            'data.habits.*.id' => ['required', 'string', 'max:100'],
            'data.habits.*.name' => ['required', 'string', 'max:120'],
            'data.routines.*' => ['required', 'array'],
            'data.routines.*.id' => ['required', 'string', 'max:100'],
            'data.routines.*.name' => ['required', 'string', 'max:120'],
        ]);

        $data = $request->input('data');
        $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        if (strlen($encoded) > self::MAX_PAYLOAD_BYTES) {
            return response()->json(['message' => 'Smart Day data cannot exceed 2 MB per account.'], 413);
        }

        $saved = $request->user()->smartDayData()->updateOrCreate([], ['data' => $data]);

        return response()->json([
            'data' => $saved->data,
            'updatedAt' => $saved->updated_at?->toISOString(),
        ]);
    }

    public function destroy(Request $request): JsonResponse
    {
        $request->user()->smartDayData()->delete();

        return response()->json(['message' => 'Smart Day database data deleted.']);
    }
}
