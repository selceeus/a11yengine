<?php

namespace App\Enums;

enum UserRole: string
{
    case SuperUser = 'super_user';
    case AgencyAdmin = 'agency_admin';
    case OrgAdmin = 'org_admin';
    case PropAdmin = 'prop_admin';
    case Editor = 'editor';
    case Viewer = 'viewer';

    /**
     * @return list<self>
     */
    public static function teamAssignableRoles(): array
    {
        return [
            self::AgencyAdmin,
            self::OrgAdmin,
            self::PropAdmin,
            self::Editor,
            self::Viewer,
        ];
    }

    /**
     * @return list<string>
     */
    public static function teamAssignableValues(): array
    {
        return array_map(
            static fn (self $role): string => $role->value,
            self::teamAssignableRoles(),
        );
    }
}
