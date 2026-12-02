import { useMutation } from "@tanstack/react-query";
import { Navigate, useLocation } from "react-router";

import { useApi } from "@/api/api-provider";
import { unwrap, type ApiSchemas } from "@/api/client";
import { paths } from "@/app/paths";
import { useAuth } from "@/auth/auth-provider";
import { Logo } from "@/components/logo";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

type Persona = ApiSchemas["DemoRole"];

const personas: { persona: Persona; name: string; description: string }[] = [
	{
		persona: "owner",
		name: "Owner",
		description:
			"Owns open and booked Sessions, including one with pending requests.",
	},
	{
		persona: "requester",
		name: "Requester",
		description:
			"Has pending and approved requests, and owns one open Session.",
	},
	{
		persona: "other",
		name: "Other",
		description: "Has pending and declined requests.",
	},
];

/** The Persona picker: signing in, signing out and switching all go through here. */
export function SignInScreen() {
	const api = useApi();
	const { session, signIn } = useAuth();
	const location = useLocation();
	const from = (location.state as { from?: string } | null)?.from;

	const login = useMutation({
		mutationFn: async (role: Persona) =>
			unwrap(await api.POST("/api/demo/login", { body: { role } })),
		onSuccess: signIn,
	});

	if (session) return <Navigate to={from ?? paths.find} replace />;

	return (
		<main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 p-4">
			<div className="flex flex-col gap-2">
				<Logo />
				<h1 className="text-2xl font-semibold tracking-tight">
					Try Tomowa as a demo Persona
				</h1>
				<p className="text-muted-foreground">
					Pick a Persona to sign in. Each one starts with different Sessions and
					requests. Demo data is shared, so please don't enter anything
					personal.
				</p>
			</div>

			{login.isError && (
				<Alert variant="destructive">
					<AlertDescription>{login.error.message}</AlertDescription>
				</Alert>
			)}

			<ul className="flex flex-col gap-3">
				{personas.map(({ persona, name, description }) => (
					<li key={persona}>
						<Card className="gap-4 py-4">
							<CardHeader className="px-4">
								<CardTitle>{name}</CardTitle>
								<CardDescription>{description}</CardDescription>
							</CardHeader>
							<CardFooter className="px-4">
								<Button
									className="h-11 flex-1"
									disabled={login.isPending}
									onClick={() => login.mutate(persona)}
								>
									Sign in as {name}
								</Button>
							</CardFooter>
						</Card>
					</li>
				))}
			</ul>
		</main>
	);
}
