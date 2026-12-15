<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;

class ActivityCompletedNotification extends Notification
{
    public function __construct(
        public readonly string $title,
        public readonly string $description,
    ) {}

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /**
     * @return array{title: string, description: string}
     */
    public function toArray(object $notifiable): array
    {
        return [
            'title' => $this->title,
            'description' => $this->description,
        ];
    }
}
