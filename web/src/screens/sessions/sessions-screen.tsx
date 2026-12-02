import { ScreenHeader } from "@/components/layout/screen-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { RequestsTab } from "./requests-tab";

export function SessionsScreen() {
	return (
		<>
			<ScreenHeader
				title="Sessions"
				description="Approve requests, keep track of what's booked, and open your meeting links."
			/>
			<Tabs defaultValue="requests" className="gap-5">
				<TabsList aria-label="Sessions">
					<TabsTrigger value="requests">Requests</TabsTrigger>
					<TabsTrigger value="upcoming">Upcoming</TabsTrigger>
				</TabsList>
				<TabsContent value="requests">
					<RequestsTab />
				</TabsContent>
				<TabsContent value="upcoming">
					{/* Bookings and open published Sessions: #75. */}
				</TabsContent>
			</Tabs>
		</>
	);
}
