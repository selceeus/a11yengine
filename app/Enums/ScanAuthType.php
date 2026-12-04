<?php

namespace App\Enums;

enum ScanAuthType: string
{
    case Basic = 'basic';
    case Header = 'header';
    case Cookie = 'cookie';
    case FormLogin = 'form_login';
    case StorageState = 'storage_state';
}
