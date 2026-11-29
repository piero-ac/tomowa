import { sessions } from "../db/schema.js";
import type {
	CreateSessionInput,
	CreateSessionResponseDto,
} from "../types/session.js";
import { assertStartsInFuture } from "./start-time.js";
import { inSchedulingTransaction } from "./transaction.js";

export type PublishInput = CreateSessionInput;

/** An Owner publishes a new open Session. Returns the new Session's id. */
export function publish(
	input: PublishInput,
): Promise<CreateSessionResponseDto> {
	return inSchedulingTransaction(async (tx) => {
		assertStartsInFuture(input.startsAt);

		const [createdSession] = await tx
			.insert(sessions)
			.values({
				ownerId: input.ownerId,
				title: input.title,
				targetLanguage: input.targetLanguage,
				helpLanguage: input.helpLanguage,
				startsAt: input.startsAt,
				durationMinutes: input.durationMinutes,
				meetingLink: input.meetingLink,
				imageKey: input.imageKey ?? null,
				description: input.description,
			})
			.returning({ sessionId: sessions.id });

		if (!createdSession) {
			throw new Error("Session could not be created.");
		}

		return createdSession;
	});
}
