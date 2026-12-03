import { Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";

import { useDeleteAvailability } from "@/api/queries/availabilities";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/**
 * "Delete availability", confirmed in a dialog. Calls `onDeleted` once the
 * Availability list no longer has it.
 */
export function DeleteAvailabilityButton({
	availabilityId,
	label,
	onDeleted,
}: {
	availabilityId: string;
	/** The language pair, e.g. "日本語 · help in Español". */
	label: string;
	onDeleted: () => void;
}) {
	const [open, setOpen] = useState(false);
	const remove = useDeleteAvailability();

	return (
		<AlertDialog
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) remove.reset();
			}}
		>
			<AlertDialogTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					className="h-11 text-destructive hover:text-destructive"
				>
					<Trash2Icon />
					Delete availability
				</Button>
			</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Delete this availability?</AlertDialogTitle>
					<AlertDialogDescription>
						People will no longer be able to propose times for {label}. Sessions
						already requested or booked from it are kept.
					</AlertDialogDescription>
				</AlertDialogHeader>
				{remove.error && (
					<Alert variant="destructive">
						<TriangleAlertIcon />
						<AlertTitle>Couldn't delete your availability</AlertTitle>
						<AlertDescription>{remove.error.message}</AlertDescription>
					</Alert>
				)}
				<AlertDialogFooter>
					<AlertDialogCancel className="h-11">
						Keep availability
					</AlertDialogCancel>
					{/* A plain Button, not AlertDialogAction, so the dialog stays open
					    until the delete succeeds (or shows why it didn't). */}
					<Button
						type="button"
						variant="destructive"
						className="h-11"
						disabled={remove.isPending}
						onClick={() =>
							remove.mutate(availabilityId, {
								onSuccess: () => {
									setOpen(false);
									onDeleted();
								},
							})
						}
					>
						Delete
					</Button>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
