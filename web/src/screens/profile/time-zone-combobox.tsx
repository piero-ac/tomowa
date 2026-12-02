import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/components/ui/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { allTimeZones, utcOffsetLabel } from "@/time-zone/time-zone";

const optionLabel = (timeZone: string) =>
	`${timeZone} · ${utcOffsetLabel(timeZone)}`;

/** A searchable picker over every IANA time zone (shadcn Combobox). */
export function TimeZoneCombobox({
	id,
	value,
	onChange,
	invalid,
	describedBy,
}: {
	id: string;
	value: string;
	onChange: (timeZone: string) => void;
	invalid?: boolean;
	describedBy?: string;
}) {
	const [open, setOpen] = useState(false);
	const zones = useMemo(() => allTimeZones(), []);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					id={id}
					variant="outline"
					role="combobox"
					aria-expanded={open}
					aria-invalid={invalid || undefined}
					aria-describedby={describedBy}
					className="w-full justify-between font-normal"
				>
					{optionLabel(value)}
					<ChevronsUpDownIcon aria-hidden="true" className="opacity-50" />
				</Button>
			</PopoverTrigger>
			<PopoverContent
				className="w-(--radix-popover-trigger-width) p-0"
				align="start"
			>
				<Command>
					<CommandInput placeholder="Search time zones" />
					<CommandList>
						<CommandEmpty>No time zone found.</CommandEmpty>
						{zones.map((zone) => (
							<CommandItem
								key={zone}
								value={zone}
								keywords={[zone.replaceAll("_", " ")]}
								onSelect={() => {
									onChange(zone);
									setOpen(false);
								}}
							>
								{optionLabel(zone)}
								<CheckIcon
									aria-hidden="true"
									className={cn(
										"ml-auto",
										zone === value ? "opacity-100" : "opacity-0",
									)}
								/>
							</CommandItem>
						))}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
