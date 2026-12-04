<?php

namespace App\Enums;

enum ScanJourneyAction: string
{
    case Visit = 'visit';
    case Click = 'click';
    case Fill = 'fill';
    case Select = 'select';
    case Check = 'check';
    case Press = 'press';
    case Submit = 'submit';
    case WaitFor = 'wait_for';
}
