import { router, usePage } from '@inertiajs/react';
import { Camera, Trash2 } from 'lucide-react';
import { useCallback, useId, useRef, useState } from 'react';
import Cropper from 'react-easy-crop';
import type { Area, Size } from 'react-easy-crop';
import AvatarController from '@/actions/App/Http/Controllers/Settings/AvatarController';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useInitials } from '@/hooks/use-initials';
import { getCroppedImg } from '@/lib/crop-image';

export default function AvatarUploader() {
    const { auth } = usePage().props;
    const user = auth.user;
    const getInitials = useInitials();

    const fileInputRef = useRef<HTMLInputElement>(null);
    const uploadButtonRef = useRef<HTMLButtonElement>(null);
    const openerRef = useRef<HTMLButtonElement>(null);
    const cropInstructionsId = useId();
    const [rawSrc, setRawSrc] = useState<string | null>(null);
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(
        null,
    );
    const [croppedArea, setCroppedArea] = useState<Area | null>(null);
    const [mediaSize, setMediaSize] = useState<Size | null>(null);
    const [cropSize, setCropSize] = useState<Size | null>(null);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);

    const onCropAreaChange = useCallback((area: Area, areaPixels: Area) => {
        setCroppedArea(area);
        setCroppedAreaPixels(areaPixels);
    }, []);

    function openFilePicker(event: React.MouseEvent<HTMLButtonElement>) {
        openerRef.current = event.currentTarget;
        fileInputRef.current?.click();
    }

    function movePhoto(x: number, y: number) {
        if (!mediaSize || !cropSize) return;
        const maxX = Math.abs(
            (mediaSize.width * zoom) / 2 - cropSize.width / 2,
        );
        const maxY = Math.abs(
            (mediaSize.height * zoom) / 2 - cropSize.height / 2,
        );
        setCrop((previous) => ({
            x: Math.max(-maxX, Math.min(maxX, previous.x + x)),
            y: Math.max(-maxY, Math.min(maxY, previous.y + y)),
        }));
    }

    function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        const objectUrl = URL.createObjectURL(file);
        setRawSrc(objectUrl);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setCroppedArea(null);
        setCroppedAreaPixels(null);
        setMediaSize(null);
        setCropSize(null);
        setUploadError(null);
        // Reset input so the same file can be re-selected
        e.target.value = '';
    }

    async function handleApply() {
        if (!rawSrc || !croppedAreaPixels) return;
        setUploading(true);
        setUploadError(null);

        try {
            const blob = await getCroppedImg(rawSrc, croppedAreaPixels);
            const file = new File([blob], 'avatar.png', { type: 'image/png' });

            const formData = new FormData();
            formData.append('avatar', file);

            router.post(AvatarController.store().url, formData, {
                forceFormData: true,
                onSuccess: () => {
                    setRawSrc(null);
                    URL.revokeObjectURL(rawSrc);
                },
                onError: () =>
                    setUploadError(
                        'Could not save your photo. Please try again.',
                    ),
                onFinish: () => setUploading(false),
            });
        } catch {
            setUploading(false);
            setUploadError('Could not crop your photo. Please try again.');
        }
    }

    function handleCancel() {
        if (rawSrc) URL.revokeObjectURL(rawSrc);
        setRawSrc(null);
    }

    function handleRemove() {
        router.delete(AvatarController.destroy().url);
    }

    return (
        <div className="flex items-center gap-4">
            <div className="relative">
                <Avatar className="h-16 w-16">
                    <AvatarImage
                        src={user.avatar ?? undefined}
                        alt={user.name}
                    />
                    <AvatarFallback className="bg-neutral-200 text-lg text-black dark:bg-neutral-700 dark:text-white">
                        {getInitials(user.name)}
                    </AvatarFallback>
                </Avatar>
                <button
                    type="button"
                    onClick={openFilePicker}
                    className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                    aria-label="Upload profile photo"
                >
                    <Camera className="h-3 w-3" />
                </button>
            </div>

            <div className="flex flex-col gap-1">
                <p className="text-sm font-medium">Profile photo</p>
                <div className="flex gap-2">
                    <Button
                        ref={uploadButtonRef}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={openFilePicker}
                    >
                        Upload photo
                    </Button>
                    {user.avatar && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleRemove}
                            className="text-destructive hover:text-destructive"
                        >
                            <Trash2 className="mr-1 h-3 w-3" />
                            Remove
                        </Button>
                    )}
                </div>
                <p className="text-xs text-muted-foreground">
                    JPG, PNG, GIF or WebP. Max 2 MB.
                </p>
            </div>

            <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                className="hidden"
                onChange={handleFileChange}
            />

            <Dialog
                open={!!rawSrc}
                onOpenChange={(open) => {
                    if (!open) handleCancel();
                }}
            >
                <DialogContent
                    className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
                    onCloseAutoFocus={(event) => {
                        const opener = openerRef.current?.isConnected
                            ? openerRef.current
                            : uploadButtonRef.current;
                        if (opener) {
                            event.preventDefault();
                            opener.focus();
                        }
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Crop your photo</DialogTitle>
                    </DialogHeader>

                    <div className="relative h-72 w-full overflow-hidden rounded bg-neutral-900">
                        {rawSrc && (
                            <Cropper
                                image={rawSrc}
                                crop={crop}
                                zoom={zoom}
                                aspect={1}
                                cropShape="round"
                                showGrid={false}
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropAreaChange={onCropAreaChange}
                                onMediaLoaded={setMediaSize}
                                onCropSizeChange={setCropSize}
                                cropperProps={{
                                    role: 'group',
                                    'aria-label': 'Photo crop area',
                                    'aria-describedby': cropInstructionsId,
                                }}
                            />
                        )}
                    </div>

                    <p
                        id={cropInstructionsId}
                        className="text-sm text-muted-foreground"
                    >
                        Use the arrow keys on the crop area or the buttons below
                        to move the photo. Hold Shift with an arrow key for
                        finer movement.
                    </p>
                    <div
                        className="flex flex-wrap gap-2"
                        role="group"
                        aria-label="Move photo"
                    >
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!mediaSize || !cropSize}
                            onClick={() => movePhoto(0, -10)}
                        >
                            Move up
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!mediaSize || !cropSize}
                            onClick={() => movePhoto(-10, 0)}
                        >
                            Move left
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!mediaSize || !cropSize}
                            onClick={() => movePhoto(10, 0)}
                        >
                            Move right
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!mediaSize || !cropSize}
                            onClick={() => movePhoto(0, 10)}
                        >
                            Move down
                        </Button>
                    </div>
                    <p role="status" className="text-sm text-muted-foreground">
                        {croppedArea &&
                            `Crop begins ${croppedArea.x.toFixed(1)}% from the left and ${croppedArea.y.toFixed(1)}% from the top of the photo.`}
                    </p>
                    {uploadError && (
                        <p role="alert" className="text-sm text-destructive">
                            {uploadError}
                        </p>
                    )}

                    <div className="flex items-center gap-3 px-1">
                        <span className="text-xs text-muted-foreground">
                            Zoom
                        </span>
                        <input
                            type="range"
                            min={1}
                            max={3}
                            step={0.05}
                            value={zoom}
                            onChange={(e) => setZoom(Number(e.target.value))}
                            className="flex-1 accent-primary"
                            aria-label="Zoom"
                        />
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleCancel}
                            disabled={uploading}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            onClick={handleApply}
                            disabled={uploading || !croppedAreaPixels}
                        >
                            {uploading ? 'Uploading…' : 'Apply & Save'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
