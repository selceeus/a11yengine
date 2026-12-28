<?php

namespace App\Enums;

enum ActivityLogEvent: string
{
    // ── Authentication ──────────────────────────────────────────────────────
    case UserLogin = 'user.login';
    case UserLogout = 'user.logout';
    case UserPasswordChanged = 'user.password_changed';
    case UserTwoFactorEnabled = 'user.2fa_enabled';
    case UserTwoFactorDisabled = 'user.2fa_disabled';

    // ── User management ────────────────────────────────────────────────────
    case UserInvited = 'user.invited';
    case UserRoleChanged = 'user.role_changed';

    // ── API keys ────────────────────────────────────────────────────────────
    case ApiKeyCreated = 'api_key.created';
    case ApiKeyRevoked = 'api_key.revoked';
    case ApiKeyDeleted = 'api_key.deleted';
    case ApiKeyUsed = 'api_key.used';
    case ApiKeyExpiringSoon = 'api_key.expiring_soon';
    case ApiKeyAutoRevoked = 'api_key.auto_revoked';

    // ── Scans ───────────────────────────────────────────────────────────────
    case ScanStarted = 'scan.started';
    case ScanCompleted = 'scan.completed';
    case ScanFailed = 'scan.failed';

    // ── Issues ──────────────────────────────────────────────────────────────
    case IssueStatusChanged = 'issue.status_changed';
    case IssueAssigned = 'issue.assigned';
    case IssueCommentAdded = 'issue.comment_added';

    // ── Audits ──────────────────────────────────────────────────────────────
    case AuditGenerated = 'audit.generated';
    case ReportExported = 'report.exported';
    case ReportShared = 'report.shared';
    case ReportShareRevoked = 'report.share_revoked';
    case AccessibilityStatementCreated = 'accessibility_statement.created';
    case AccessibilityStatementUpdated = 'accessibility_statement.updated';

    // ── Properties / Organisations ──────────────────────────────────────────
    case PropertyCreated = 'property.created';
    case PropertyUpdated = 'property.updated';
    case PropertyDeleted = 'property.deleted';
    case OrganizationCreated = 'organization.created';
    case OrganizationUpdated = 'organization.updated';
    case OrganizationDeleted = 'organization.deleted';

    // ── Integrations ────────────────────────────────────────────────────────
    case IntegrationConnected = 'integration.connected';
    case IntegrationUpdated = 'integration.updated';
    case IntegrationDisconnected = 'integration.disconnected';
    case IntegrationTestFailed = 'integration.test_failed';

    // ── Scan authentication ────────────────────────────────────────────────
    case ScanAuthProfileCreated = 'scan_auth_profile.created';
    case ScanAuthProfileUpdated = 'scan_auth_profile.updated';
    case ScanAuthProfileDeleted = 'scan_auth_profile.deleted';

    // ── Scan journeys ───────────────────────────────────────────────────────
    case JourneyCreated = 'journey.created';
    case JourneyUpdated = 'journey.updated';
    case JourneyDeleted = 'journey.deleted';

    // ── Scheduled scans ─────────────────────────────────────────────────────
    case ScheduledScanCreated = 'scheduled_scan.created';
    case ScheduledScanUpdated = 'scheduled_scan.updated';
    case ScheduledScanDeleted = 'scheduled_scan.deleted';
    case ScheduledScanPaused = 'scheduled_scan.paused';

    // ── Notification routes ─────────────────────────────────────────────────
    case EmailNotificationRouteCreated = 'notification_route.email.created';
    case EmailNotificationRouteDeleted = 'notification_route.email.deleted';
    case WebhookNotificationRouteCreated = 'notification_route.webhook.created';
    case WebhookNotificationRouteDeleted = 'notification_route.webhook.deleted';

    // ── Security ────────────────────────────────────────────────────────────
    case UserLoginFailed = 'user.login_failed';

    // ── Access reviews ──────────────────────────────────────────────────────
    case AccessReviewStarted = 'access_review.started';
    case AccessReviewCompleted = 'access_review.completed';
    case UserAccessConfirmed = 'access_review.user_confirmed';
    case UserAccessRevoked = 'access_review.user_revoked';

    // ── System ──────────────────────────────────────────────────────────────
    case ActivityLogPruned = 'activity_log.pruned';

    public function label(): string
    {
        return match ($this) {
            self::UserLogin => 'Logged in',
            self::UserLogout => 'Logged out',
            self::UserPasswordChanged => 'Changed password',
            self::UserTwoFactorEnabled => 'Enabled two-factor authentication',
            self::UserTwoFactorDisabled => 'Disabled two-factor authentication',
            self::UserInvited => 'Invited a new team member',
            self::UserRoleChanged => 'Role changed',
            self::ApiKeyCreated => 'Created API key',
            self::ApiKeyRevoked => 'Revoked API key',
            self::ApiKeyDeleted => 'Deleted API key',
            self::ApiKeyUsed => 'API key used',
            self::ScanStarted => 'Scan started',
            self::ScanCompleted => 'Scan completed',
            self::ScanFailed => 'Scan failed',
            self::IssueStatusChanged => 'Issue status changed',
            self::IssueAssigned => 'Issue assigned',
            self::IssueCommentAdded => 'Comment added to issue',

            self::AuditGenerated => 'Audit generated',
            self::ReportExported => 'Report exported',
            self::ReportShared => 'Report shared',
            self::ReportShareRevoked => 'Report share link revoked',
            self::AccessibilityStatementCreated => 'Accessibility statement created',
            self::AccessibilityStatementUpdated => 'Accessibility statement updated',
            self::PropertyCreated => 'Property created',
            self::PropertyUpdated => 'Property updated',
            self::PropertyDeleted => 'Property deleted',
            self::OrganizationCreated => 'Organisation created',
            self::OrganizationUpdated => 'Organisation updated',
            self::OrganizationDeleted => 'Organisation deleted',
            self::UserLoginFailed => 'Failed login attempt',
            self::AccessReviewStarted => 'Access review started',
            self::AccessReviewCompleted => 'Access review completed',
            self::UserAccessConfirmed => 'User access confirmed',
            self::UserAccessRevoked => 'User access revoked',
            self::ApiKeyExpiringSoon => 'API key expiring soon',
            self::ApiKeyAutoRevoked => 'API key auto-revoked',
            self::ActivityLogPruned => 'Activity log pruned',
            self::IntegrationConnected => 'Integration connected',
            self::IntegrationUpdated => 'Integration updated',
            self::IntegrationDisconnected => 'Integration disconnected',
            self::IntegrationTestFailed => 'Integration test failed',
            self::ScanAuthProfileCreated => 'Scan authentication profile created',
            self::ScanAuthProfileUpdated => 'Scan authentication profile updated',
            self::ScanAuthProfileDeleted => 'Scan authentication profile deleted',
            self::JourneyCreated => 'Scan journey created',
            self::JourneyUpdated => 'Scan journey updated',
            self::JourneyDeleted => 'Scan journey deleted',
            self::ScheduledScanCreated => 'Scheduled scan created',
            self::ScheduledScanUpdated => 'Scheduled scan updated',
            self::ScheduledScanDeleted => 'Scheduled scan deleted',
            self::ScheduledScanPaused => 'Scheduled scan paused',
            self::EmailNotificationRouteCreated => 'Email notification route created',
            self::EmailNotificationRouteDeleted => 'Email notification route deleted',
            self::WebhookNotificationRouteCreated => 'Webhook notification route created',
            self::WebhookNotificationRouteDeleted => 'Webhook notification route deleted',
        };
    }

    public function category(): string
    {
        return match ($this) {
            self::UserLogin,
            self::UserLogout,
            self::UserPasswordChanged,
            self::UserTwoFactorEnabled,
            self::UserTwoFactorDisabled => 'authentication',

            self::UserInvited,
            self::UserRoleChanged => 'team',

            self::ApiKeyCreated,
            self::ApiKeyRevoked,
            self::ApiKeyDeleted,
            self::ApiKeyUsed,
            self::ApiKeyExpiringSoon,
            self::ApiKeyAutoRevoked => 'api',

            self::ScanStarted,
            self::ScanCompleted,
            self::ScanFailed => 'scan',

            self::IssueStatusChanged,
            self::IssueAssigned,
            self::IssueCommentAdded => 'issue',

            self::AuditGenerated => 'audit',
            self::ReportExported,
            self::ReportShared,
            self::ReportShareRevoked,
            self::AccessibilityStatementCreated,
            self::AccessibilityStatementUpdated => 'report',

            self::PropertyCreated,
            self::PropertyUpdated,
            self::PropertyDeleted,
            self::OrganizationCreated,
            self::OrganizationUpdated => 'settings',
            self::OrganizationDeleted,
            self::IntegrationConnected,
            self::IntegrationUpdated,
            self::IntegrationDisconnected,
            self::IntegrationTestFailed,
            self::ScanAuthProfileCreated,
            self::ScanAuthProfileUpdated,
            self::ScanAuthProfileDeleted,
            self::JourneyCreated,
            self::JourneyUpdated,
            self::JourneyDeleted,
            self::ScheduledScanCreated,
            self::ScheduledScanUpdated,
            self::ScheduledScanDeleted,
            self::ScheduledScanPaused,
            self::EmailNotificationRouteCreated,
            self::EmailNotificationRouteDeleted,
            self::WebhookNotificationRouteCreated,
            self::WebhookNotificationRouteDeleted => 'settings',

            self::UserLoginFailed => 'authentication',

            self::AccessReviewStarted,
            self::AccessReviewCompleted,
            self::UserAccessConfirmed,
            self::UserAccessRevoked => 'team',

            self::ActivityLogPruned => 'system',
        };
    }
}
