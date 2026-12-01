import { z } from "zod";

export const personaSchema = z.enum(["owner", "requester", "other"]);

export const demoLoginSchema = z
	.object({
		role: personaSchema,
	})
	.strict();

export type Persona = z.infer<typeof personaSchema>;
