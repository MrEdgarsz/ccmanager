import {describe, it, expect, beforeEach, vi} from 'vitest';
import {ProcessError} from '../types/errors.js';
import {
	WorktreeHookTracker,
	type WorktreeHookFailure,
} from './worktreeHookTracker.js';

describe('WorktreeHookTracker', () => {
	let tracker: WorktreeHookTracker;

	beforeEach(() => {
		tracker = new WorktreeHookTracker();
	});

	it('removes the entry silently after a successful hook', async () => {
		const onFailure = vi.fn();
		tracker.on('failure', onFailure);

		tracker.track('post_creation', '/wt/feature', 'feature', () =>
			Promise.resolve(),
		);
		expect(tracker.inFlightCount()).toBe(1);

		await tracker.drain();

		expect(tracker.inFlightCount()).toBe(0);
		expect(onFailure).not.toHaveBeenCalled();
	});

	it('emits a failure event with the ProcessError when the hook rejects', async () => {
		const failures: WorktreeHookFailure[] = [];
		tracker.on('failure', failure => failures.push(failure));

		const error = new ProcessError({
			command: 'exit 1',
			exitCode: 1,
			message: 'failed',
		});

		tracker.track('post_creation', '/wt/feature', 'feature', () =>
			Promise.reject(error),
		);
		await tracker.drain();

		expect(failures).toHaveLength(1);
		expect(failures[0]).toMatchObject({
			kind: 'post_creation',
			worktreePath: '/wt/feature',
			branch: 'feature',
			error,
		});
		expect(tracker.inFlightCount()).toBe(0);
	});

	it('wraps non-ProcessError rejections into a ProcessError', async () => {
		const failures: WorktreeHookFailure[] = [];
		tracker.on('failure', failure => failures.push(failure));

		tracker.track('post_deletion', '/wt/feature', 'feature', () =>
			Promise.reject(new Error('boom')),
		);
		await tracker.drain();

		expect(failures).toHaveLength(1);
		expect(failures[0]?.error).toBeInstanceOf(ProcessError);
		expect(failures[0]?.error.message).toBe('boom');
	});

	it('handles multiple concurrent hooks and emits one failure per failed entry', async () => {
		const failures: WorktreeHookFailure[] = [];
		tracker.on('failure', failure => failures.push(failure));

		tracker.track('post_creation', '/wt/a', 'a', () =>
			Promise.reject(
				new ProcessError({command: 'a', exitCode: 1, message: 'a-fail'}),
			),
		);
		tracker.track('post_creation', '/wt/b', 'b', () => Promise.resolve());
		tracker.track('post_deletion', '/wt/c', 'c', () =>
			Promise.reject(
				new ProcessError({command: 'c', exitCode: 1, message: 'c-fail'}),
			),
		);

		expect(tracker.inFlightCount()).toBe(3);
		await tracker.drain();

		expect(failures.map(f => f.worktreePath).sort()).toEqual([
			'/wt/a',
			'/wt/c',
		]);
		expect(tracker.inFlightCount()).toBe(0);
	});

	it('assigns unique ids per tracked entry', async () => {
		const settled: Array<{id: string}> = [];
		tracker.on('settled', entry => settled.push(entry));

		tracker.track('post_creation', '/wt/a', 'a', () => Promise.resolve());
		tracker.track('post_creation', '/wt/b', 'b', () => Promise.resolve());
		tracker.track('post_creation', '/wt/c', 'c', () => Promise.resolve());

		await tracker.drain();

		const ids = settled.map(s => s.id);
		expect(new Set(ids).size).toBe(3);
	});
});
