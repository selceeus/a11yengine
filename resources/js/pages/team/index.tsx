import { Form, Head, Link, usePage, useForm } from '@inertiajs/react';
import { useRef, useState } from 'react';
import SendInvitationController from '@/actions/App/Http/Controllers/SendInvitationController';
import * as TeamController from '@/actions/App/Http/Controllers/TeamController';
import InputError from '@/components/input-error';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type Member = {
    id: number;
    name: string;
    email: string;
    created_at: string;
};

type Invitation = {
    id: number;
    email: string;
    created_at: string;
};

type Role = {
    value: string;
    label: string;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Team', href: TeamController.index().url },
];

function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

export default function Index({
    members,
    invitations,
    canManageTeam,
    availableRoles,
}: {
    members: Member[];
    invitations: Invitation[];
    canManageTeam: boolean;
    availableRoles: Role[];
}) {
    const { flash, auth } = usePage().props;
    const [inviteOpen, setInviteOpen] = useState(false);
    const emailRef = useRef<HTMLInputElement>(null);

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Team" />

            <div className="flex flex-col gap-8 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="mb-4 text-2xl font-bold">Team</h1>
                    <div className="flex flex-wrap gap-2">
                        {canManageTeam && (
                            <AddMemberDialog availableRoles={availableRoles} />
                        )}
                        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm">Invite a team member</Button>
                            </DialogTrigger>
                            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
                                <DialogHeader>
                                    <DialogTitle>
                                        Invite a team member
                                    </DialogTitle>
                                    <DialogDescription>
                                        Send an invitation to a team member's
                                        email address.
                                    </DialogDescription>
                                </DialogHeader>
                                <Form
                                    {...SendInvitationController.form()}
                                    className="flex flex-col gap-4"
                                    onSuccess={() => setInviteOpen(false)}
                                    onError={() => {
                                        requestAnimationFrame(() =>
                                            emailRef.current?.focus(),
                                        );
                                    }}
                                >
                                    {({ errors, processing, clearErrors }) => (
                                        <>
                                            <div className="grid gap-2">
                                                <Label htmlFor="invite-email">
                                                    Email address (required)
                                                </Label>
                                                <Input
                                                    ref={emailRef}
                                                    id="invite-email"
                                                    name="email"
                                                    type="email"
                                                    placeholder="colleague@example.com"
                                                    autoComplete="off"
                                                    required
                                                    aria-invalid={
                                                        errors.email
                                                            ? true
                                                            : undefined
                                                    }
                                                    aria-describedby={
                                                        errors.email
                                                            ? 'invite-email-error'
                                                            : undefined
                                                    }
                                                    onChange={() =>
                                                        clearErrors('email')
                                                    }
                                                />
                                                <InputError
                                                    id="invite-email-error"
                                                    message={errors.email}
                                                />
                                            </div>
                                            <div className="flex flex-wrap justify-end gap-2">
                                                <DialogClose asChild>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                    >
                                                        Cancel
                                                    </Button>
                                                </DialogClose>
                                                <Button
                                                    type="submit"
                                                    disabled={processing}
                                                >
                                                    {processing
                                                        ? 'Sending…'
                                                        : 'Send invitation'}
                                                </Button>
                                            </div>
                                        </>
                                    )}
                                </Form>
                            </DialogContent>
                        </Dialog>
                    </div>
                </div>

                {flash.status && (
                    <Alert>
                        <AlertDescription>{flash.status}</AlertDescription>
                    </Alert>
                )}

                {/* Members */}
                <section>
                    <h2 className="mb-4 text-sm">Members ({members.length})</h2>
                    <div className="rounded border bg-card">
                        <table className="data-table w-full text-sm">
                            <thead>
                                <tr className="text-muted-foreground">
                                    <th className="px-4 py-2 text-left font-medium">
                                        Name
                                    </th>
                                    <th className="px-4 py-2 text-left font-medium">
                                        Email
                                    </th>
                                    <th className="px-4 py-2 text-left font-medium">
                                        Joined
                                    </th>
                                    <th className="px-4 py-2" />
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {members.map((member) => (
                                    <tr key={member.id}>
                                        <td className="px-4 py-3 font-medium">
                                            {member.name}
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {member.email}
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {formatDate(member.created_at)}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            {canManageTeam && (
                                                <div className="flex items-center justify-end gap-2">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        asChild
                                                    >
                                                        <Link
                                                            href={
                                                                TeamController.edit(
                                                                    {
                                                                        user: member.id,
                                                                    },
                                                                ).url
                                                            }
                                                        >
                                                            Edit
                                                        </Link>
                                                    </Button>
                                                    {member.id !==
                                                        auth.user.id && (
                                                        <RemoveMemberButton
                                                            member={member}
                                                        />
                                                    )}
                                                </div>
                                            )}
                                            {!canManageTeam &&
                                                member.id !== auth.user.id && (
                                                    <RemoveMemberButton
                                                        member={member}
                                                    />
                                                )}
                                        </td>
                                    </tr>
                                ))}
                                {members.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="px-4 py-6 text-center text-muted-foreground"
                                        >
                                            No members yet.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* Pending Invitations */}
                {invitations.length > 0 && (
                    <section>
                        <h2 className="mb-4 text-sm">
                            Pending Invitations ({invitations.length})
                        </h2>
                        <div className="rounded border bg-card">
                            <table className="data-table w-full text-sm">
                                <thead>
                                    <tr className="text-muted-foreground">
                                        <th className="px-4 py-2 text-left font-medium">
                                            Email
                                        </th>
                                        <th className="px-4 py-2 text-left font-medium">
                                            Sent
                                        </th>
                                        <th className="px-4 py-2" />
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {invitations.map((invitation) => (
                                        <tr key={invitation.id}>
                                            <td className="px-4 py-3">
                                                {invitation.email}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {formatDate(
                                                    invitation.created_at,
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <CancelInvitationButton
                                                    invitation={invitation}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}
            </div>
        </AppLayout>
    );
}

function AddMemberDialog({ availableRoles }: { availableRoles: Role[] }) {
    const [open, setOpen] = useState(false);
    const contentRef = useRef<HTMLDivElement>(null);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="sm">Add member</Button>
            </DialogTrigger>
            <DialogContent
                ref={contentRef}
                className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
            >
                <DialogHeader>
                    <DialogTitle>Add team member</DialogTitle>
                    <DialogDescription>
                        Create a new user and add them directly to your team.
                    </DialogDescription>
                </DialogHeader>
                <Form
                    {...TeamController.store.form()}
                    aria-label="Add team member"
                    className="flex flex-col gap-5"
                    onSuccess={() => setOpen(false)}
                    onError={() => {
                        requestAnimationFrame(() =>
                            contentRef.current
                                ?.querySelector<HTMLElement>(
                                    '[aria-invalid="true"]',
                                )
                                ?.focus(),
                        );
                    }}
                >
                    {({ errors, processing, clearErrors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="member-name">
                                    Name (required)
                                </Label>
                                <Input
                                    id="member-name"
                                    name="name"
                                    type="text"
                                    autoComplete="off"
                                    required
                                    aria-invalid={
                                        errors.name ? true : undefined
                                    }
                                    aria-describedby={
                                        errors.name
                                            ? 'member-name-error'
                                            : undefined
                                    }
                                    onChange={() => clearErrors('name')}
                                />
                                <InputError
                                    id="member-name-error"
                                    message={errors.name}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="member-email">
                                    Email address (required)
                                </Label>
                                <Input
                                    id="member-email"
                                    name="email"
                                    type="email"
                                    autoComplete="off"
                                    required
                                    aria-invalid={
                                        errors.email ? true : undefined
                                    }
                                    aria-describedby={
                                        errors.email
                                            ? 'member-email-error'
                                            : undefined
                                    }
                                    onChange={() => clearErrors('email')}
                                />
                                <InputError
                                    id="member-email-error"
                                    message={errors.email}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="member-password">
                                    Temporary password (required)
                                </Label>
                                <Input
                                    id="member-password"
                                    name="password"
                                    type="password"
                                    autoComplete="new-password"
                                    required
                                    aria-invalid={
                                        errors.password ? true : undefined
                                    }
                                    aria-describedby={
                                        errors.password
                                            ? 'member-password-help member-password-error'
                                            : 'member-password-help'
                                    }
                                    onChange={() => clearErrors('password')}
                                />
                                <p
                                    id="member-password-help"
                                    className="text-xs text-muted-foreground"
                                >
                                    The user will be required to change this on
                                    first login.
                                </p>
                                <InputError
                                    id="member-password-error"
                                    message={errors.password}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="member-password-confirmation">
                                    Confirm password (required)
                                </Label>
                                <Input
                                    id="member-password-confirmation"
                                    name="password_confirmation"
                                    type="password"
                                    autoComplete="new-password"
                                    required
                                    aria-invalid={
                                        errors.password_confirmation
                                            ? true
                                            : undefined
                                    }
                                    aria-describedby={
                                        errors.password_confirmation
                                            ? 'member-password-confirmation-error'
                                            : undefined
                                    }
                                    onChange={() =>
                                        clearErrors(
                                            'password',
                                            'password_confirmation',
                                        )
                                    }
                                />
                                <InputError
                                    id="member-password-confirmation-error"
                                    message={errors.password_confirmation}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="member-role">
                                    Role (optional)
                                </Label>
                                <Select
                                    name="role"
                                    onValueChange={() => clearErrors('role')}
                                >
                                    <SelectTrigger
                                        id="member-role"
                                        aria-invalid={
                                            errors.role ? true : undefined
                                        }
                                        aria-describedby={
                                            errors.role
                                                ? 'member-role-error'
                                                : undefined
                                        }
                                    >
                                        <SelectValue placeholder="No role assigned" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {availableRoles.map((role) => (
                                            <SelectItem
                                                key={role.value}
                                                value={role.value}
                                            >
                                                {role.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    id="member-role-error"
                                    message={errors.role}
                                />
                            </div>
                            <div className="flex flex-wrap justify-end gap-2">
                                <DialogClose asChild>
                                    <Button type="button" variant="outline">
                                        Cancel
                                    </Button>
                                </DialogClose>
                                <Button type="submit" disabled={processing}>
                                    {processing ? 'Adding…' : 'Add member'}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </DialogContent>
        </Dialog>
    );
}

function RemoveMemberButton({ member }: { member: Member }) {
    const { delete: destroy, processing } = useForm();

    function handleRemove() {
        if (!confirm(`Remove ${member.name} from the team?`)) return;
        destroy(TeamController.destroyMember({ user: member.id }).url);
    }

    return (
        <Button
            variant="destructive"
            size="sm"
            onClick={handleRemove}
            disabled={processing}
        >
            Remove
        </Button>
    );
}

function CancelInvitationButton({ invitation }: { invitation: Invitation }) {
    const { delete: destroy, processing } = useForm();

    function handleCancel() {
        if (!confirm(`Cancel invitation for ${invitation.email}?`)) return;
        destroy(
            TeamController.destroyInvitation({ invitation: invitation.id }).url,
        );
    }

    return (
        <Button
            variant="outline"
            size="sm"
            onClick={handleCancel}
            disabled={processing}
        >
            Cancel
        </Button>
    );
}
