<?php

test('public registration screen is disabled', function (): void {
    $this->get('/register')->assertNotFound();
});

test('public registration cannot create users or agencies', function (): void {
    $this->post('/register', [
        'agency_name' => 'Test Agency',
        'name' => 'Test User',
        'email' => 'test@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
    ])->assertNotFound();

    $this->assertGuest();
    $this->assertDatabaseMissing('users', ['email' => 'test@example.com']);
    $this->assertDatabaseMissing('agencies', ['name' => 'Test Agency']);
});
