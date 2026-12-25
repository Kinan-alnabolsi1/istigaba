<?php

use App\Modules\Chat\Http\Controllers\ChatController;
use Illuminate\Support\Facades\Route;

foreach (['me' => ['auth:api', 'role:Citizen'], 'operations' => ['auth:api', 'role:Dispatcher', 'permission:chat.use']] as $audience => $middleware) {
    Route::middleware($middleware)->name("chat.$audience.")->prefix($audience)->group(function (): void {
        Route::get('reports/{reportId}/chat-messages', [ChatController::class, 'index'])->middleware('throttle:authenticated')->name('index');
        Route::post('reports/{reportId}/chat-messages', [ChatController::class, 'store'])->middleware('throttle:chat-send')->name('store');
    });
}
