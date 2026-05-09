import {EventEmitter} from 'events';
import {ProcessError} from '../types/errors.js';
import {logger} from '../utils/logger.js';

export type WorktreeHookKind = 'post_creation' | 'post_deletion';

export interface WorktreeHookFailure {
	id: string;
	kind: WorktreeHookKind;
	worktreePath: string;
	branch: string;
	error: ProcessError;
}

interface InFlightEntry {
	id: string;
	kind: WorktreeHookKind;
	worktreePath: string;
	branch: string;
	promise: Promise<void>;
}

/**
 * Tracks background worktree hook executions (post_creation, post_deletion).
 *
 * Successes are silent — entries are removed without notification. Failures
 * are queued and emitted as `'failure'` events so the App can surface them
 * the next time the user lands on a safe view (menu/dashboard).
 *
 * Multiple concurrent hooks may run; each gets a unique id. Subscribers
 * receive every failure individually.
 */
export class WorktreeHookTracker extends EventEmitter {
	private inFlight = new Map<string, InFlightEntry>();
	private nextId = 1;

	/**
	 * Register a backgrounded hook execution.
	 *
	 * The provided `run` function is invoked immediately; it should return a
	 * Promise that resolves on success or rejects with a ProcessError on hook
	 * failure. The tracker manages cleanup and failure event emission.
	 */
	track(
		kind: WorktreeHookKind,
		worktreePath: string,
		branch: string,
		run: () => Promise<void>,
	): string {
		const id = `wht-${this.nextId++}`;
		const promise = run().then(
			() => {
				this.inFlight.delete(id);
				this.emit('settled', {id, kind, worktreePath, branch});
			},
			(error: unknown) => {
				this.inFlight.delete(id);
				const processError =
					error instanceof ProcessError
						? error
						: new ProcessError({
								command: `${kind} hook`,
								message: error instanceof Error ? error.message : String(error),
								exitCode: 1,
							});
				logger.warn(
					`Background ${kind} hook failed for ${worktreePath} (${branch}): ${processError.message}`,
				);
				const failure: WorktreeHookFailure = {
					id,
					kind,
					worktreePath,
					branch,
					error: processError,
				};
				this.emit('failure', failure);
				this.emit('settled', {id, kind, worktreePath, branch});
			},
		);

		this.inFlight.set(id, {id, kind, worktreePath, branch, promise});
		return id;
	}

	/**
	 * Returns the number of hooks currently in flight. Primarily for tests.
	 */
	inFlightCount(): number {
		return this.inFlight.size;
	}

	/**
	 * Wait for all currently in-flight hooks to settle. Used by tests so they
	 * can deterministically observe failure emissions without racing.
	 */
	async drain(): Promise<void> {
		const promises = Array.from(this.inFlight.values()).map(
			entry => entry.promise,
		);
		await Promise.allSettled(promises);
	}

	/**
	 * Reset internal state. Used by tests.
	 */
	reset(): void {
		this.inFlight.clear();
		this.nextId = 1;
		this.removeAllListeners();
	}
}

export const worktreeHookTracker = new WorktreeHookTracker();
