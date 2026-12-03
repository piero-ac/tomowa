import { cn } from "@/lib/utils";

/** The Tomowa mark and wordmark, as in the design. */
export function Logo({ className }: { className?: string }) {
	return (
		<div
			className={cn(
				"flex items-center gap-2 text-lg font-bold tracking-tight",
				className,
			)}
		>
			<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
				<circle cx="10" cy="14" r="8" className="fill-[#c2410c]" />
				<circle
					cx="18"
					cy="14"
					r="8"
					className="fill-[#1c1917] dark:fill-[#fafaf9]"
					fillOpacity=".85"
				/>
			</svg>
			<span>Tomowa</span>
		</div>
	);
}
