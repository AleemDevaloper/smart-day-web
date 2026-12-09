<?php

use App\Http\Controllers\Api\AssistantController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\SmartDayDataController;
use App\Http\Controllers\Api\WebPushController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/push/vapid-public-key', [WebPushController::class, 'publicKey']);
    Route::middleware('throttle:30,1')->group(function () {
        Route::post('/push/sync', [WebPushController::class, 'sync']);
        Route::post('/push/unsubscribe', [WebPushController::class, 'unsubscribe']);
    });

    Route::middleware('throttle:10,1')->group(function () {
        Route::post('/auth/register', [AuthController::class, 'register']);
        Route::post('/auth/login', [AuthController::class, 'login']);
    });

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/assistant/chat', [AssistantController::class, 'chat'])->middleware('throttle:10,1');
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/smartday-data', [SmartDayDataController::class, 'show']);
        Route::put('/smartday-data', [SmartDayDataController::class, 'store']);
        Route::delete('/smartday-data', [SmartDayDataController::class, 'destroy']);
    });
});
