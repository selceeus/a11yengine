import { router, useForm } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import PropertyAuthProfileController from '@/actions/App/Http/Controllers/PropertyAuthProfileController';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type AuthType = 'basic' | 'header' | 'cookie' | 'form_login' | 'storage_state';

type AuthProfile = {
    id: number;
    name: string;
    type: AuthType;
    is_active: boolean;
    config: Record<string, string | null>;
    credential_names: string[];
};

type ProfileForm = {
    name: string;
    type: AuthType;
    is_active: boolean;
    read_only_acknowledged: boolean;
    username: string;
    password: string;
    login_url: string;
    username_selector: string;
    password_selector: string;
    submit_selector: string;
    success_selector: string;
    success_url_pattern: string;
    headers_json: string;
    cookies_json: string;
    storage_state_json: string;
};

type TextProfileField = Exclude<
    keyof ProfileForm,
    'is_active' | 'read_only_acknowledged'
>;

const initialForm: ProfileForm = {
    name: '',
    type: 'basic',
    is_active: true,
    read_only_acknowledged: false,
    username: '',
    password: '',
    login_url: '',
    username_selector: '',
    password_selector: '',
    submit_selector: '',
    success_selector: '',
    success_url_pattern: '',
    headers_json: '',
    cookies_json: '',
    storage_state_json: '',
};

export default function AuthenticationSettings({
    propertyId,
    profiles,
}: {
    propertyId: number;
    profiles: AuthProfile[];
}) {
    const [editingId, setEditingId] = useState<number | null>(null);
    const [testStatus, setTestStatus] = useState<string | null>(null);
    const [testError, setTestError] = useState<string | null>(null);
    const [isTesting, setIsTesting] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [actionStatus, setActionStatus] = useState<string | null>(null);
    const profileNameRef = useRef<HTMLInputElement>(null);
    const form = useForm<ProfileForm>(initialForm);
    const editingProfile = profiles.find((profile) => profile.id === editingId);
    const requiresNewCredentials =
        editingId === null || editingProfile?.type !== form.data.type;

    useEffect(() => {
        const firstInvalidField = document.querySelector<HTMLElement>(
            '[aria-invalid="true"]',
        );
        if (Object.keys(form.errors).length > 0) {
            firstInvalidField?.focus();
        }
    }, [form.errors]);

    function selectProfile(profile: AuthProfile) {
        setEditingId(profile.id);
        setTestStatus(null);
        setTestError(null);
        setActionStatus(null);
        form.clearErrors();
        form.setData({
            ...initialForm,
            name: profile.name,
            type: profile.type,
            is_active: profile.is_active,
            read_only_acknowledged: true,
            login_url: profile.config.login_url ?? '',
            username_selector: profile.config.username_selector ?? '',
            password_selector: profile.config.password_selector ?? '',
            submit_selector: profile.config.submit_selector ?? '',
            success_selector: profile.config.success_selector ?? '',
            success_url_pattern: profile.config.success_url_pattern ?? '',
        });
    }

    function startNewProfile(statusMessage: string | null = null) {
        setEditingId(null);
        setTestStatus(null);
        setTestError(null);
        setActionStatus(statusMessage);
        form.reset();
        form.clearErrors();
        profileNameRef.current?.focus();
    }

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setTestStatus(null);
        setTestError(null);

        const options = {
            preserveScroll: true,
            onSuccess: () =>
                startNewProfile(
                    editingId === null
                        ? 'Authentication profile saved.'
                        : 'Authentication profile updated.',
                ),
        };

        if (editingId === null) {
            form.post(
                PropertyAuthProfileController.store(propertyId).url,
                options,
            );
        } else {
            form.patch(
                PropertyAuthProfileController.update({
                    property: propertyId,
                    profile_id: editingId,
                }).url,
                options,
            );
        }
    }

    function testProfile() {
        if (editingId === null) {
            return;
        }

        setTestStatus(null);
        setTestError(null);
        setActionStatus(null);
        setIsTesting(true);
        router.post(
            PropertyAuthProfileController.test({
                property: propertyId,
                profile_id: editingId,
            }).url,
            {},
            {
                preserveScroll: true,
                onSuccess: () =>
                    setTestStatus(
                        'Authentication succeeded and one page was scanned.',
                    ),
                onError: (errors) =>
                    setTestError(
                        errors.auth_test ?? 'The authentication test failed.',
                    ),
                onFinish: () => setIsTesting(false),
            },
        );
    }

    function deleteProfile() {
        if (
            editingId === null ||
            !window.confirm('Delete this authentication profile?')
        ) {
            return;
        }

        router.delete(
            PropertyAuthProfileController.destroy({
                property: propertyId,
                profile_id: editingId,
            }).url,
            {
                preserveScroll: true,
                onStart: () => setIsDeleting(true),
                onSuccess: () =>
                    startNewProfile('Authentication profile deleted.'),
                onFinish: () => setIsDeleting(false),
            },
        );
    }

    const setText =
        (key: TextProfileField) =>
        (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            form.setData(key, event.target.value);
        };

    const isRequired = () => requiresNewCredentials;
    const statusMessage = form.processing
        ? 'Saving authentication profile.'
        : isTesting
          ? 'Testing authentication profile.'
          : isDeleting
            ? 'Deleting authentication profile.'
            : (actionStatus ?? testStatus ?? '');

    return (
        <section className="max-w-3xl space-y-6">
            <div>
                <h2 className="text-xl font-semibold">
                    Authenticated scanning
                </h2>
                <p className="mt-1 text-sm text-foreground">
                    Credentials are encrypted at rest and only sent to the
                    property&apos;s base origin. Secret values are never sent
                    back to this page.
                </p>
            </div>

            {profiles.length > 0 && (
                <div className="space-y-2">
                    <h3 className="text-sm font-medium">Saved profiles</h3>
                    <ul className="space-y-2">
                        {profiles.map((profile) => (
                            <li
                                key={profile.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded border border-foreground/50 p-3"
                            >
                                <div>
                                    <p className="font-medium">
                                        {profile.name}
                                    </p>
                                    <p className="text-xs text-foreground">
                                        {profile.type.replace('_', ' ')}
                                        {profile.is_active
                                            ? ' · Used for scans'
                                            : ' · Not active'}
                                        {profile.credential_names.length > 0
                                            ? ` · Saved names: ${profile.credential_names.join(', ')}`
                                            : ''}
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="focus-visible:ring-foreground"
                                    onClick={() => selectProfile(profile)}
                                >
                                    Edit {profile.name}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <div className="rounded border border-foreground/50 bg-card p-5">
                <form onSubmit={submit} className="space-y-5">
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="font-medium">
                            {editingId === null
                                ? 'Add profile'
                                : `Edit ${editingProfile?.name ?? 'profile'}`}
                        </h3>
                        {editingId !== null && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="focus-visible:ring-foreground"
                                onClick={() => startNewProfile()}
                            >
                                Add another profile
                            </Button>
                        )}
                    </div>

                    <p className="text-sm text-foreground">
                        Fields marked <span aria-hidden="true">*</span> are
                        required. When editing a profile, leave secret fields
                        blank to keep their saved values.
                    </p>

                    <div className="grid gap-2">
                        <Label htmlFor="auth-profile-name">
                            Profile name <span aria-hidden="true">*</span>
                        </Label>
                        <Input
                            id="auth-profile-name"
                            ref={profileNameRef}
                            value={form.data.name}
                            onChange={setText('name')}
                            required
                            aria-invalid={Boolean(form.errors.name)}
                            aria-describedby={
                                form.errors.name
                                    ? 'auth-profile-name-error'
                                    : undefined
                            }
                            className="border-foreground/50 focus-visible:ring-foreground"
                        />
                        <InputError
                            id="auth-profile-name-error"
                            message={form.errors.name}
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="auth-profile-type">
                            Authentication method
                        </Label>
                        <Select
                            value={form.data.type}
                            onValueChange={(value) =>
                                form.setData('type', value as AuthType)
                            }
                        >
                            <SelectTrigger
                                id="auth-profile-type"
                                aria-invalid={Boolean(form.errors.type)}
                                aria-describedby={
                                    form.errors.type
                                        ? 'auth-profile-type-error'
                                        : undefined
                                }
                                className="border-foreground/50 focus-visible:ring-foreground"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="basic">
                                    HTTP Basic
                                </SelectItem>
                                <SelectItem value="form_login">
                                    Form login
                                </SelectItem>
                                <SelectItem value="header">
                                    Request headers
                                </SelectItem>
                                <SelectItem value="cookie">Cookies</SelectItem>
                                <SelectItem value="storage_state">
                                    Playwright storage state
                                </SelectItem>
                            </SelectContent>
                        </Select>
                        <InputError
                            id="auth-profile-type-error"
                            message={form.errors.type}
                        />
                    </div>

                    {(form.data.type === 'basic' ||
                        form.data.type === 'form_login') && (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="auth-username">
                                    Target-site username{' '}
                                    {isRequired() && (
                                        <span aria-hidden="true">*</span>
                                    )}
                                </Label>
                                <Input
                                    id="auth-username"
                                    value={form.data.username}
                                    onChange={setText('username')}
                                    autoComplete="username"
                                    spellCheck={false}
                                    required={isRequired()}
                                    aria-invalid={Boolean(form.errors.username)}
                                    aria-describedby={
                                        form.errors.username
                                            ? 'auth-username-error'
                                            : 'auth-username-help'
                                    }
                                    className="border-foreground/50 focus-visible:ring-foreground"
                                />
                                <p
                                    id="auth-username-help"
                                    className="text-xs text-foreground"
                                >
                                    {editingId !== null
                                        ? 'Leave blank to keep the saved value.'
                                        : 'Enter the account used for the target site.'}
                                </p>
                                <InputError
                                    id="auth-username-error"
                                    message={form.errors.username}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="auth-password">
                                    Target-site password{' '}
                                    {isRequired() && (
                                        <span aria-hidden="true">*</span>
                                    )}
                                </Label>
                                <Input
                                    id="auth-password"
                                    type="password"
                                    value={form.data.password}
                                    onChange={setText('password')}
                                    autoComplete="current-password"
                                    required={isRequired()}
                                    aria-invalid={Boolean(form.errors.password)}
                                    aria-describedby={
                                        form.errors.password
                                            ? 'auth-password-error'
                                            : 'auth-password-help'
                                    }
                                    className="border-foreground/50 focus-visible:ring-foreground"
                                />
                                <p
                                    id="auth-password-help"
                                    className="text-xs text-foreground"
                                >
                                    {editingId !== null
                                        ? 'Leave blank to keep the saved value. Pasting is supported.'
                                        : 'Pasting is supported.'}
                                </p>
                                <InputError
                                    id="auth-password-error"
                                    message={form.errors.password}
                                />
                            </div>
                        </>
                    )}

                    {form.data.type === 'form_login' && (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="auth-login-url">
                                    Login URL <span aria-hidden="true">*</span>
                                </Label>
                                <Input
                                    id="auth-login-url"
                                    type="url"
                                    value={form.data.login_url}
                                    onChange={setText('login_url')}
                                    required
                                    aria-invalid={Boolean(
                                        form.errors.login_url,
                                    )}
                                    aria-describedby={
                                        form.errors.login_url
                                            ? 'auth-login-url-error'
                                            : undefined
                                    }
                                    className="border-foreground/50 focus-visible:ring-foreground"
                                />
                                <InputError
                                    id="auth-login-url-error"
                                    message={form.errors.login_url}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="auth-username-selector">
                                    Username field selector{' '}
                                    <span aria-hidden="true">*</span>
                                </Label>
                                <Input
                                    id="auth-username-selector"
                                    value={form.data.username_selector}
                                    onChange={setText('username_selector')}
                                    placeholder="#email"
                                    required
                                    aria-invalid={Boolean(
                                        form.errors.username_selector,
                                    )}
                                    aria-describedby={
                                        form.errors.username_selector
                                            ? 'auth-username-selector-error'
                                            : undefined
                                    }
                                    className="border-foreground/50 focus-visible:ring-foreground"
                                />
                                <InputError
                                    id="auth-username-selector-error"
                                    message={form.errors.username_selector}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="auth-password-selector">
                                    Password field selector{' '}
                                    <span aria-hidden="true">*</span>
                                </Label>
                                <Input
                                    id="auth-password-selector"
                                    value={form.data.password_selector}
                                    onChange={setText('password_selector')}
                                    placeholder="#password"
                                    required
                                    aria-invalid={Boolean(
                                        form.errors.password_selector,
                                    )}
                                    aria-describedby={
                                        form.errors.password_selector
                                            ? 'auth-password-selector-error'
                                            : undefined
                                    }
                                    className="border-foreground/50 focus-visible:ring-foreground"
                                />
                                <InputError
                                    id="auth-password-selector-error"
                                    message={form.errors.password_selector}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="auth-submit-selector">
                                    Submit button selector{' '}
                                    <span aria-hidden="true">*</span>
                                </Label>
                                <Input
                                    id="auth-submit-selector"
                                    value={form.data.submit_selector}
                                    onChange={setText('submit_selector')}
                                    placeholder="button[type=submit]"
                                    required
                                    aria-invalid={Boolean(
                                        form.errors.submit_selector,
                                    )}
                                    aria-describedby={
                                        form.errors.submit_selector
                                            ? 'auth-submit-selector-error'
                                            : undefined
                                    }
                                    className="border-foreground/50 focus-visible:ring-foreground"
                                />
                                <InputError
                                    id="auth-submit-selector-error"
                                    message={form.errors.submit_selector}
                                />
                            </div>
                            <fieldset className="grid gap-2">
                                <legend className="text-sm font-medium">
                                    Login success condition{' '}
                                    <span aria-hidden="true">*</span>
                                </legend>
                                <p className="text-xs text-foreground">
                                    Provide a selector that appears after login
                                    or a URL substring to wait for.
                                </p>
                                <Label htmlFor="auth-success-selector">
                                    Success selector
                                </Label>
                                <Input
                                    id="auth-success-selector"
                                    value={form.data.success_selector}
                                    onChange={setText('success_selector')}
                                    aria-invalid={Boolean(
                                        form.errors.success_selector,
                                    )}
                                    aria-describedby={
                                        form.errors.success_selector
                                            ? 'auth-success-error'
                                            : 'auth-success-help'
                                    }
                                    className="border-foreground/50 focus-visible:ring-foreground"
                                />
                                <Label htmlFor="auth-success-url">
                                    Or success URL contains
                                </Label>
                                <Input
                                    id="auth-success-url"
                                    value={form.data.success_url_pattern}
                                    onChange={setText('success_url_pattern')}
                                    aria-invalid={Boolean(
                                        form.errors.success_url_pattern,
                                    )}
                                    aria-describedby={
                                        form.errors.success_url_pattern
                                            ? 'auth-success-error'
                                            : 'auth-success-help'
                                    }
                                    className="border-foreground/50 focus-visible:ring-foreground"
                                />
                                <p
                                    id="auth-success-help"
                                    className="text-xs text-foreground"
                                >
                                    A matching selector or URL substring is
                                    required.
                                </p>
                                <InputError
                                    id="auth-success-error"
                                    message={
                                        form.errors.success_selector ??
                                        form.errors.success_url_pattern
                                    }
                                />
                            </fieldset>
                        </>
                    )}

                    {form.data.type === 'header' && (
                        <div className="grid gap-2">
                            <Label htmlFor="auth-headers">
                                Request headers (JSON object){' '}
                                {isRequired() && (
                                    <span aria-hidden="true">*</span>
                                )}
                            </Label>
                            <Textarea
                                id="auth-headers"
                                value={form.data.headers_json}
                                onChange={setText('headers_json')}
                                placeholder={'{"X-Access-Key":"your-secret"}'}
                                rows={4}
                                required={isRequired()}
                                aria-invalid={Boolean(form.errors.headers_json)}
                                aria-describedby={
                                    form.errors.headers_json
                                        ? 'auth-headers-error'
                                        : 'auth-headers-help'
                                }
                                className="border-foreground/50 focus-visible:ring-foreground"
                            />
                            <p
                                id="auth-headers-help"
                                className="text-xs text-foreground"
                            >
                                {editingId !== null
                                    ? `Saved names: ${editingProfile?.credential_names.join(', ') || 'none'}. Leave blank to keep saved values.`
                                    : 'Headers are sent only to the property origin.'}
                            </p>
                            <InputError
                                id="auth-headers-error"
                                message={form.errors.headers_json}
                            />
                        </div>
                    )}

                    {form.data.type === 'cookie' && (
                        <div className="grid gap-2">
                            <Label htmlFor="auth-cookies">
                                Cookies (JSON array){' '}
                                {isRequired() && (
                                    <span aria-hidden="true">*</span>
                                )}
                            </Label>
                            <Textarea
                                id="auth-cookies"
                                value={form.data.cookies_json}
                                onChange={setText('cookies_json')}
                                placeholder={
                                    '[{"name":"session","value":"your-secret"}]'
                                }
                                rows={4}
                                required={isRequired()}
                                aria-invalid={Boolean(form.errors.cookies_json)}
                                aria-describedby={
                                    form.errors.cookies_json
                                        ? 'auth-cookies-error'
                                        : 'auth-cookies-help'
                                }
                                className="border-foreground/50 focus-visible:ring-foreground"
                            />
                            <p
                                id="auth-cookies-help"
                                className="text-xs text-foreground"
                            >
                                {editingId !== null
                                    ? `Saved names: ${editingProfile?.credential_names.join(', ') || 'none'}. Leave blank to keep saved values.`
                                    : 'Cookies are scoped to the property origin.'}
                            </p>
                            <InputError
                                id="auth-cookies-error"
                                message={form.errors.cookies_json}
                            />
                        </div>
                    )}

                    {form.data.type === 'storage_state' && (
                        <div className="grid gap-2">
                            <Label htmlFor="auth-storage-state">
                                Playwright storage state (JSON){' '}
                                {isRequired() && (
                                    <span aria-hidden="true">*</span>
                                )}
                            </Label>
                            <Textarea
                                id="auth-storage-state"
                                value={form.data.storage_state_json}
                                onChange={setText('storage_state_json')}
                                placeholder='{"cookies":[],"origins":[]}'
                                rows={6}
                                required={isRequired()}
                                aria-invalid={Boolean(
                                    form.errors.storage_state_json,
                                )}
                                aria-describedby={
                                    form.errors.storage_state_json
                                        ? 'auth-storage-state-error'
                                        : 'auth-storage-state-help'
                                }
                                className="border-foreground/50 focus-visible:ring-foreground"
                            />
                            <p
                                id="auth-storage-state-help"
                                className="text-xs text-foreground"
                            >
                                {editingId !== null
                                    ? 'Leave blank to keep the saved storage state.'
                                    : 'Only cookies and local storage for this property origin are used.'}
                            </p>
                            <InputError
                                id="auth-storage-state-error"
                                message={form.errors.storage_state_json}
                            />
                        </div>
                    )}

                    <div className="grid gap-2">
                        <Label
                            htmlFor="auth-active-profile"
                            className="flex items-center gap-2"
                        >
                            <Checkbox
                                id="auth-active-profile"
                                checked={form.data.is_active}
                                onCheckedChange={(checked) =>
                                    form.setData('is_active', checked === true)
                                }
                                className="border-foreground/50 focus-visible:ring-foreground"
                            />
                            Use this profile for scans
                        </Label>
                    </div>
                    <div className="grid gap-2">
                        <Label
                            htmlFor="auth-read-only"
                            className="flex items-start gap-2"
                        >
                            <Checkbox
                                id="auth-read-only"
                                checked={form.data.read_only_acknowledged}
                                onCheckedChange={(checked) =>
                                    form.setData(
                                        'read_only_acknowledged',
                                        checked === true,
                                    )
                                }
                                required
                                aria-required="true"
                                aria-invalid={Boolean(
                                    form.errors.read_only_acknowledged,
                                )}
                                aria-describedby={
                                    form.errors.read_only_acknowledged
                                        ? 'auth-read-only-error'
                                        : 'auth-read-only-help'
                                }
                                className="border-foreground/50 focus-visible:ring-foreground"
                            />
                            <span>
                                I confirm this account is read-only and safe for
                                automated scanning.{' '}
                                <span aria-hidden="true">*</span>
                            </span>
                        </Label>
                        <p
                            id="auth-read-only-help"
                            className="text-xs text-foreground"
                        >
                            The crawler skips links containing logout, signout,
                            delete, or destroy. Page checks also block non-GET
                            form submissions.
                        </p>
                        <InputError
                            id="auth-read-only-error"
                            message={form.errors.read_only_acknowledged}
                        />
                    </div>

                    <p
                        role="alert"
                        aria-atomic="true"
                        className="text-sm text-destructive"
                    >
                        {testError ?? ''}
                    </p>
                    <p
                        role="status"
                        aria-atomic="true"
                        className="text-sm text-foreground"
                    >
                        {statusMessage}
                    </p>

                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="submit"
                            disabled={form.processing}
                            className="focus-visible:ring-foreground"
                        >
                            {form.processing
                                ? 'Saving…'
                                : editingId === null
                                  ? 'Save profile'
                                  : 'Update profile'}
                        </Button>
                        {editingId !== null && (
                            <>
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={isTesting}
                                    className="focus-visible:ring-foreground"
                                    onClick={testProfile}
                                >
                                    {isTesting ? 'Testing…' : 'Test login'}
                                </Button>
                                <Button
                                    type="button"
                                    variant="destructive"
                                    disabled={isDeleting}
                                    className="focus-visible:ring-foreground"
                                    onClick={deleteProfile}
                                >
                                    Delete profile
                                </Button>
                            </>
                        )}
                        {editingId !== null && (
                            <Button
                                type="button"
                                variant="ghost"
                                className="focus-visible:ring-foreground"
                                onClick={() => startNewProfile()}
                            >
                                Cancel editing
                            </Button>
                        )}
                    </div>
                </form>
            </div>
        </section>
    );
}
