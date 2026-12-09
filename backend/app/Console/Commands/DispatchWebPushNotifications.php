<?php

namespace App\Console\Commands;

use App\Services\WebPushDispatcher;
use Illuminate\Console\Command;

class DispatchWebPushNotifications extends Command
{
    protected $signature = 'smartday:dispatch-web-push';

    protected $description = 'Send due Smart Day browser push notifications.';

    public function handle(WebPushDispatcher $dispatcher): int
    {
        $sent = $dispatcher->dispatchDue();
        $this->info("Sent {$sent} browser push notification(s).");

        return self::SUCCESS;
    }
}
