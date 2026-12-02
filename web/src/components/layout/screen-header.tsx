import type { ReactNode } from "react";

/** A screen's title and intro line, as at the top of each artboard. */
export function ScreenHeader({
	title,
	description,
}: {
	title: string;
	description?: ReactNode;
}) {
	return (
		<div className="flex flex-col gap-1">
			<h1 className="text-[26px] leading-tight font-semibold tracking-tight desktop:text-3xl">
				{title}
			</h1>
			{description && <p className="text-muted-foreground">{description}</p>}
		</div>
	);
}
