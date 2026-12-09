<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Minishlink\WebPush\VAPID;

class GenerateWebPushKeys extends Command
{
    protected $signature = 'webpush:generate-vapid-keys';

    protected $description = 'Generate VAPID keys for browser push notifications.';

    public function handle(): int
    {
        $keys = VAPID::createVapidKeys();
        $this->line('WEB_PUSH_VAPID_PUBLIC_KEY='.$keys['publicKey']);
        $this->line('WEB_PUSH_VAPID_PRIVATE_KEY='.$keys['privateKey']);
        $this->warn('Keep the private key only in Laravel server environment variables. Do not commit it.');

        return self::SUCCESS;
    }
}
