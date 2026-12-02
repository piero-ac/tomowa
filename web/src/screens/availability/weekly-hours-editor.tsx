import { PlusIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Toggle } from "@/components/ui/toggle";

import {
	formatHours,
	openMinutes,
	toMinutes,
	toTime,
	weekdays,
} from "./weekly-hours";

/** A window being edited; `id` keeps React keys and labels stable. */
export interface DraftWindow {
	id: number;
	weekday: number;
	startTime: string;
	endTime: string;
}

const DAY_END = 24 * 60;

/**
 * The design's weekly-hours editor: one toggle per weekday (showing its open
 * hours) and the From/To windows of the selected day, on quarter hours.
 * "24:00" (the end of the day) shows as 00:00 in the time input.
 */
export function WeeklyHoursEditor({
	windows,
	onChange,
}: {
	windows: DraftWindow[];
	onChange: (windows: DraftWindow[]) => void;
}) {
	const [weekday, setWeekday] = useState(
		() => windows.toSorted((a, b) => a.weekday - b.weekday)[0]?.weekday ?? 1,
	);
	const idPrefix = useId();
	const day = weekdays.find((d) => d.weekday === weekday) ?? weekdays[0];
	const dayWindows = windows.filter((w) => w.weekday === weekday);

	const update = (id: number, patch: Partial<DraftWindow>) =>
		onChange(windows.map((w) => (w.id === id ? { ...w, ...patch } : w)));

	const addWindow = () => {
		const lastEnd = Math.max(0, ...dayWindows.map((w) => toMinutes(w.endTime)));
		const start =
			dayWindows.length === 0 ? 19 * 60 : Math.min(lastEnd, DAY_END - 60);
		const id = Math.max(0, ...windows.map((w) => w.id)) + 1;
		onChange([
			...windows,
			{
				id,
				weekday,
				startTime: toTime(start),
				endTime: toTime(Math.min(start + 60, DAY_END)),
			},
		]);
	};

	return (
		<div className="flex flex-col gap-5">
			<div
				role="group"
				aria-label="Day of the week"
				className="grid grid-cols-7 gap-1"
			>
				{weekdays.map((d) => {
					const minutes = openMinutes(
						windows.filter((w) => w.weekday === d.weekday),
					);
					return (
						<Toggle
							key={d.weekday}
							variant="outline"
							aria-label={d.full}
							pressed={d.weekday === weekday}
							onPressedChange={() => setWeekday(d.weekday)}
							className="h-14 min-w-0 flex-col gap-0 px-0 leading-tight data-[state=on]:border-foreground"
						>
							<span>{d.short}</span>
							<span className="text-xs text-muted-foreground">
								{minutes ? formatHours(minutes) : "–"}
							</span>
						</Toggle>
					);
				})}
			</div>

			<div className="flex flex-col gap-3">
				<h3 className="text-base leading-tight font-semibold">{day.full}</h3>
				{dayWindows.length === 0 && (
					<p className="text-sm text-muted-foreground">
						Closed. Add a window to let people propose times on this day.
					</p>
				)}
				{dayWindows.map((w) => {
					const fromId = `${idPrefix}-from-${w.id}`;
					const toId = `${idPrefix}-to-${w.id}`;
					return (
						<div
							key={w.id}
							role="group"
							aria-label={`${day.full} window`}
							className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-end gap-2"
						>
							<Field className="gap-2">
								<FieldLabel htmlFor={fromId}>From</FieldLabel>
								<Input
									id={fromId}
									type="time"
									step={900}
									className="h-11"
									value={w.startTime}
									onChange={(e) => update(w.id, { startTime: e.target.value })}
								/>
							</Field>
							<Field className="gap-2">
								<FieldLabel htmlFor={toId}>To</FieldLabel>
								<Input
									id={toId}
									type="time"
									step={900}
									className="h-11"
									value={w.endTime === "24:00" ? "00:00" : w.endTime}
									onChange={(e) =>
										update(w.id, {
											endTime:
												e.target.value === "00:00" ? "24:00" : e.target.value,
										})
									}
								/>
							</Field>
							<Button
								type="button"
								variant="outline"
								size="icon"
								className="size-11"
								aria-label="Remove window"
								onClick={() => onChange(windows.filter((x) => x.id !== w.id))}
							>
								<Trash2Icon />
							</Button>
						</div>
					);
				})}
				<Button
					type="button"
					variant="outline"
					className="h-11"
					onClick={addWindow}
				>
					<PlusIcon />
					Add window
				</Button>
			</div>
		</div>
	);
}
