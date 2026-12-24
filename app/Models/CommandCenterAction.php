<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CommandCenterAction extends Model
{
    /** @use HasFactory<\Database\Factories\CommandCenterActionFactory> */
    use HasFactory;

    protected $fillable = ['user_id', 'property_id', 'request_key', 'preview_fingerprint', 'scan_id'];
}
