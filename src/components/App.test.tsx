import React from 'react';
import {render} from 'ink-testing-library';
import {
	beforeAll,
	beforeEach,
	afterEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import {Effect} from 'effect';
import type {Effect as EffectType} from 'effect';
import type {
	Session as SessionType,
	Worktree,
	CreateWorktreeResult,
	GitProject,
	DevcontainerConfig,
	MenuAction,
} from '../types/index.js';
import {ENV_VARS} from '../constants/env.js';
import {ProcessError} from '../types/errors.js';
import {worktreeHookTracker} from '../services/worktreeHookTracker.js';

type AppComponent = typeof import('./App.js').default;

type MenuMockProps = {
	onMenuAction: (action: MenuAction) => void | Promise<void>;
	onSelectRecentProject?: (project: GitProject) => void | Promise<void>;
	error?: string | null;
};

type NewWorktreeMockProps = {
	onComplete: (request: {
		creationMode: 'manual' | 'prompt';
		path: string;
		branch?: string;
		baseBranch: string;
		copySessionData: boolean;
		copyClaudeDirectory: boolean;
		skipHooks: boolean;
		presetId?: string;
		initialPrompt?: string;
		projectPath?: string;
		autoDirectoryPattern?: string;
	}) => void | Promise<void>;
	onCancel: () => void | Promise<void>;
};

type DeleteWorktreeMockProps = {
	onComplete: (
		worktreePaths: string[],
		deleteBranch: boolean,
		skipHooks: boolean,
	) => void | Promise<void>;
	onCancel: () => void | Promise<void>;
};

type SessionMockProps = {
	session: SessionType;
	sessionManager: MockSessionManager;
	onReturnToMenu: () => void | Promise<void>;
};

type CreateWorktreeEffect = (
	path: string,
	branch: string,
	baseBranch: string,
	copySessionData: boolean,
	copyClaudeDirectory: boolean,
	skipHooks?: boolean,
) => EffectType.Effect<CreateWorktreeResult, unknown, never>;

type DeleteWorktreeEffect = (
	worktreePath: string,
	options: {
		deleteBranch: boolean;
		skipHooks?: boolean;
		onCoreDone?: () => void;
	},
) => EffectType.Effect<
	{worktreePath: string; branch: string; deleteBranch: boolean},
	unknown,
	never
>;

let App: AppComponent;

let menuProps: MenuMockProps | undefined;
let newWorktreeProps: NewWorktreeMockProps | undefined;
let deleteWorktreeProps: DeleteWorktreeMockProps | undefined;
let sessionProps: SessionMockProps | undefined;

const createWorktreeEffectMock = vi.fn<CreateWorktreeEffect>();
const deleteWorktreeEffectMock = vi.fn<DeleteWorktreeEffect>();
const runPostCreationHookEffectMock = vi.fn<
	(...args: unknown[]) => EffectType.Effect<void, unknown, never>
>(() => Effect.void);
const runPostDeletionHookEffectMock = vi.fn<
	(...args: unknown[]) => EffectType.Effect<void, unknown, never>
>(() => Effect.void);

const mockSession = {
	id: 'session-1',
} as unknown as SessionType;

class MockSessionManager {
	on = vi.fn((_: string, __: (...args: unknown[]) => void) => this);
	off = vi.fn((_: string, __: (...args: unknown[]) => void) => this);
	getSessionById = vi.fn((_: string) => null as SessionType | null);
	getSessionsForWorktree = vi.fn((_: string) => [] as SessionType[]);
	getAllSessions = vi.fn(() => [] as SessionType[]);
	destroySession = vi.fn((_: string) => {});
	cancelAutoApproval = vi.fn((_: string, __?: string) => {});
	createSessionWithPresetEffect = vi.fn((_: string, __?: string) =>
		Effect.succeed(mockSession),
	);
	createSessionWithDevcontainerEffect = vi.fn(
		(_: string, __?: Record<string, unknown>) => Effect.succeed(mockSession),
	);
}

const sessionManagers: MockSessionManager[] = [];

const getManagerForProjectMock = vi.fn((_: string | undefined) => {
	const manager = new MockSessionManager();
	sessionManagers.push(manager);
	return manager;
});

const configReaderMock = {
	getSelectPresetOnStart: vi.fn(() => false),
	getShortcuts: vi.fn(() => ({
		returnToMenu: {ctrl: true, key: 'e'},
		cancel: {key: 'escape'},
		detach: {ctrl: true, key: 'e'},
	})),
};

const projectManagerMock = {
	addRecentProject: vi.fn(),
};

const worktreeNameGeneratorMock = {
	generateBranchNameEffect: vi.fn(() =>
		Effect.succeed('fix/trim-worktree-name'),
	),
};

function createInkMock<TProps>(
	label: string,
	onRender?: (props: TProps) => void,
) {
	return async () => {
		const ReactActual = await vi.importActual<typeof import('react')>('react');
		const {Text} = await vi.importActual<typeof import('ink')>('ink');

		const Component = (props: TProps) => {
			onRender?.(props);
			return ReactActual.createElement(Text, null, label);
		};

		return {
			__esModule: true,
			default: Component,
		};
	};
}

vi.mock('../services/sessionManager.js', () => ({
	SessionManager: MockSessionManager,
}));

vi.mock('../services/globalSessionOrchestrator.js', () => ({
	globalSessionOrchestrator: {
		getManagerForProject: getManagerForProjectMock,
		destroyAllSessions: vi.fn(),
		getProjectPaths: vi.fn(() => []),
		getProjectSessions: vi.fn(() => []),
	},
}));

vi.mock('../services/projectManager.js', () => ({
	projectManager: projectManagerMock,
}));

vi.mock('../services/config/configReader.js', () => ({
	configReader: configReaderMock,
}));

vi.mock('../services/worktreeNameGenerator.js', () => ({
	worktreeNameGenerator: worktreeNameGeneratorMock,
}));

vi.mock('../services/worktreeService.js', () => ({
	WorktreeService: vi.fn(function () {
		return {
			createWorktreeEffect: (...args: Parameters<CreateWorktreeEffect>) =>
				createWorktreeEffectMock(...args),
			deleteWorktreeEffect: (...args: Parameters<DeleteWorktreeEffect>) =>
				deleteWorktreeEffectMock(...args),
			runPostCreationHookEffect: (...args: unknown[]) =>
				runPostCreationHookEffectMock(...args),
			runPostDeletionHookEffect: (...args: unknown[]) =>
				runPostDeletionHookEffectMock(...args),
			getAllBranchesEffect: () => Effect.succeed([] as string[]),
		};
	}),
}));

vi.mock(
	'./Menu.js',
	createInkMock<MenuMockProps>('Menu View', props => (menuProps = props)),
);
vi.mock(
	'./Dashboard.js',
	createInkMock('Dashboard View', () => {}),
);
vi.mock(
	'./NewWorktree.js',
	createInkMock<NewWorktreeMockProps>('New Worktree View', props => {
		newWorktreeProps = props;
	}),
);
vi.mock(
	'./DeleteWorktree.js',
	createInkMock<DeleteWorktreeMockProps>('Delete Worktree View', props => {
		deleteWorktreeProps = props;
	}),
);
vi.mock(
	'./Session.js',
	createInkMock<SessionMockProps>('Session View', props => {
		sessionProps = props;
	}),
);
vi.mock('./MergeWorktree.js', createInkMock('Merge Worktree View'));
vi.mock('./Configuration.js', createInkMock('Configuration View'));
vi.mock('./PresetSelector.js', createInkMock('Preset Selector View'));
vi.mock(
	'./RemoteBranchSelector.js',
	createInkMock('Remote Branch Selector View'),
);

vi.mock('./LoadingSpinner.js', async () => {
	const ReactActual = await vi.importActual<typeof import('react')>('react');
	const {Text} = await vi.importActual<typeof import('ink')>('ink');

	const Component = ({message, color}: {message: string; color: string}) => {
		return ReactActual.createElement(Text, null, `${message} [${color}]`);
	};

	return {
		__esModule: true,
		default: Component,
	};
});

beforeAll(async () => {
	App = (await import('./App.js')).default;
});

const flush = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

const waitForCondition = async (
	condition: () => boolean,
	timeout = 200,
	interval = 5,
) => {
	const deadline = Date.now() + timeout;
	while (!condition()) {
		if (Date.now() > deadline) {
			throw new Error('Timed out waiting for condition');
		}
		await flush(interval);
	}
};

beforeEach(() => {
	menuProps = undefined;
	newWorktreeProps = undefined;
	deleteWorktreeProps = undefined;
	sessionProps = undefined;
	worktreeHookTracker.reset();
	createWorktreeEffectMock.mockReset();
	deleteWorktreeEffectMock.mockReset();
	runPostCreationHookEffectMock.mockReset();
	runPostCreationHookEffectMock.mockImplementation(() => Effect.void);
	runPostDeletionHookEffectMock.mockReset();
	runPostDeletionHookEffectMock.mockImplementation(() => Effect.void);
	createWorktreeEffectMock.mockImplementation((path, branch) =>
		Effect.succeed({
			worktree: {
				path,
				branch,
				isMainWorktree: false,
				hasSession: false,
			} as Worktree,
		}),
	);
	deleteWorktreeEffectMock.mockImplementation(worktreePath =>
		Effect.succeed({
			worktreePath,
			branch: 'feature',
			deleteBranch: true,
		}),
	);
	sessionManagers.length = 0;
	getManagerForProjectMock.mockClear();
	configReaderMock.getSelectPresetOnStart.mockReset();
	configReaderMock.getSelectPresetOnStart.mockReturnValue(false);
	projectManagerMock.addRecentProject.mockReset();
	worktreeNameGeneratorMock.generateBranchNameEffect.mockReset();
	worktreeNameGeneratorMock.generateBranchNameEffect.mockImplementation(() =>
		Effect.succeed('fix/trim-worktree-name'),
	);
});

afterEach(() => {
	delete process.env[ENV_VARS.MULTI_PROJECT_ROOT];
});

describe('App component view state', () => {
	it('renders the menu view by default', async () => {
		const {lastFrame, unmount} = render(<App version="test" />);
		await flush(40);

		expect(lastFrame()).toContain('Menu View');

		unmount();
	});

	it('renders the project list view first in multi-project mode', async () => {
		const original = process.env[ENV_VARS.MULTI_PROJECT_ROOT];
		process.env[ENV_VARS.MULTI_PROJECT_ROOT] = '/tmp/projects';

		const {lastFrame, unmount} = render(<App multiProject version="test" />);
		await flush();

		expect(lastFrame()).toContain('Dashboard View');

		unmount();

		if (original !== undefined) {
			process.env[ENV_VARS.MULTI_PROJECT_ROOT] = original;
		}
	});
});

describe('App component loading state machine', () => {
	it('displays copying message while creating a worktree with session data', async () => {
		let resolveWorktree: (() => void) | undefined;

		createWorktreeEffectMock.mockImplementation(() =>
			Effect.tryPromise({
				try: () =>
					new Promise<CreateWorktreeResult>(resolve => {
						resolveWorktree = () =>
							resolve({
								worktree: {
									path: '/tmp/test',
									branch: 'feature',
									isMainWorktree: false,
									hasSession: false,
								} as Worktree,
							});
					}),
				catch: (error: unknown) => error as never,
			}),
		);

		const {lastFrame, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		const menu = menuProps!;
		const selectPromise = Promise.resolve(
			menu.onMenuAction({type: 'newWorktree'}),
		);
		await waitForCondition(() => Boolean(newWorktreeProps));

		const newWorktree = newWorktreeProps!;
		const createPromise = Promise.resolve(
			newWorktree.onComplete({
				creationMode: 'manual',
				path: '/tmp/test',
				branch: 'feature',
				baseBranch: 'main',
				copySessionData: true,
				copyClaudeDirectory: false,
				skipHooks: false,
			}),
		);
		await flush();

		expect(lastFrame()).toContain(
			'Creating worktree and copying session data...',
		);

		resolveWorktree?.();
		await createPromise;
		await selectPromise;
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);

		expect(lastFrame()).toContain('Menu View');

		unmount();
	});

	it('auto-starts the prompt-first session with the created worktree path', async () => {
		const {lastFrame, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));
		expect(sessionManagers).toHaveLength(1);

		const sessionManager = sessionManagers[0]!;
		const menu = menuProps!;
		await Promise.resolve(menu.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		await Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'prompt',
				path: '/tmp/project',
				projectPath: '/tmp/project',
				autoDirectoryPattern: '../{branch}',
				baseBranch: 'main',
				presetId: 'claude',
				initialPrompt: 'trim worktree name output',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: false,
			}),
		);

		const createdPath = createWorktreeEffectMock.mock.calls[0]?.[0] as string;

		await waitForCondition(
			() => sessionManager.createSessionWithPresetEffect.mock.calls.length > 0,
			200,
		);
		await waitForCondition(
			() => lastFrame()?.includes('Session View') ?? false,
		);

		expect(sessionManager.createSessionWithPresetEffect).toHaveBeenCalledWith(
			createdPath,
			'claude',
			'trim worktree name output',
		);
		expect(sessionProps?.session).toEqual(mockSession);

		unmount();
	});

	it('surfaces a background post-creation hook failure on the menu via the tracker', async () => {
		runPostCreationHookEffectMock.mockImplementation(() =>
			Effect.fail(
				new ProcessError({
					command: 'exit 1',
					exitCode: 1,
					message: 'Hook exited with code 1',
				}),
			),
		);

		const {lastFrame, stdin, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		await Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'manual',
				path: '/tmp/test',
				branch: 'feature',
				baseBranch: 'main',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: false,
			}),
		);

		// Phase 1 succeeds, App returns to menu, then the tracker surfaces
		// the backgrounded hook failure on the next render of the menu view.
		await waitForCondition(
			() => lastFrame()?.includes('Worktree hook error') ?? false,
			500,
		);

		expect(lastFrame()).toContain('Post-creation hook failed');
		expect(lastFrame()).toContain('Hook exited with code 1');
		expect(lastFrame()).toContain('Press any key to return to the menu');

		await flush(120);
		stdin.write('x');
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);

		unmount();
	});

	it('shows a hook error screen before returning to menu when pre-creation hook fails', async () => {
		createWorktreeEffectMock.mockImplementation(() =>
			Effect.fail(
				new ProcessError({
					command: 'exit 1',
					exitCode: 1,
					message: 'Hook exited with code 1',
				}),
			),
		);

		const {lastFrame, stdin, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		await Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'manual',
				path: '/tmp/test',
				branch: 'feature',
				baseBranch: 'main',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: false,
			}),
		);

		await waitForCondition(
			() => lastFrame()?.includes('Worktree hook error') ?? false,
		);

		expect(lastFrame()).toContain('Pre-creation hook failed');
		expect(lastFrame()).toContain('Hook exited with code 1');
		expect(lastFrame()).toContain('Press any key to return to the menu');

		await flush(120);
		stdin.write('x');
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);

		unmount();
	});

	it('ignores immediate input on the background-hook-error screen so the error remains visible', async () => {
		runPostCreationHookEffectMock.mockImplementation(() =>
			Effect.fail(
				new ProcessError({
					command: 'exit 1',
					exitCode: 1,
					message: 'Hook exited with code 1',
				}),
			),
		);

		const {lastFrame, stdin, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		await Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'manual',
				path: '/tmp/test',
				branch: 'feature',
				baseBranch: 'main',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: false,
			}),
		);

		await waitForCondition(
			() => lastFrame()?.includes('Worktree hook error') ?? false,
			500,
		);

		stdin.write('x');
		await flush(40);

		expect(lastFrame()).toContain('Worktree hook error');
		expect(lastFrame()).toContain('Hook exited with code 1');

		await flush(120);
		stdin.write('x');
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);

		unmount();
	});

	it('uses the created worktree path when auto-starting a prompt-first session', async () => {
		createWorktreeEffectMock.mockImplementation((_path, branch) =>
			Effect.succeed({
				worktree: {
					path: '/tmp/resolved-worktree',
					branch,
					isMainWorktree: false,
					hasSession: false,
				} as Worktree,
			}),
		);

		const {unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));
		const sessionManager = sessionManagers[0]!;

		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		await Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'prompt',
				path: '../relative-worktree',
				projectPath: '/tmp/project',
				autoDirectoryPattern: '../{branch}',
				baseBranch: 'main',
				presetId: 'claude',
				initialPrompt: 'trim worktree name output',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: false,
			}),
		);

		await waitForCondition(
			() => sessionManager.createSessionWithPresetEffect.mock.calls.length > 0,
			200,
		);

		expect(sessionManager.createSessionWithPresetEffect).toHaveBeenCalledWith(
			'/tmp/resolved-worktree',
			'claude',
			'trim worktree name output',
		);

		unmount();
	});

	it('displays branch deletion message while deleting worktrees', async () => {
		let resolveDelete:
			| ((value: {
					worktreePath: string;
					branch: string;
					deleteBranch: boolean;
			  }) => void)
			| undefined;

		deleteWorktreeEffectMock.mockImplementation(() =>
			Effect.tryPromise({
				try: () =>
					new Promise<{
						worktreePath: string;
						branch: string;
						deleteBranch: boolean;
					}>(resolve => {
						resolveDelete = resolve;
					}),
				catch: (error: unknown) => error as never,
			}),
		);

		const {lastFrame, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		const menu = menuProps!;
		const selectPromise = Promise.resolve(
			menu.onMenuAction({type: 'deleteWorktree'}),
		);
		await waitForCondition(() => Boolean(deleteWorktreeProps));

		const deleteWorktree = deleteWorktreeProps!;
		const deletePromise = Promise.resolve(
			deleteWorktree.onComplete(['/tmp/test'], true, false),
		);
		await flush();

		expect(lastFrame()).toContain('Deleting worktrees and branches...');

		resolveDelete?.({
			worktreePath: '/tmp/test',
			branch: 'feature',
			deleteBranch: true,
		});
		await deletePromise;
		await selectPromise;
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);

		expect(lastFrame()).toContain('Menu View');

		unmount();
	});

	it('forwards skipHooks=true through createWorktreeEffect', async () => {
		const {unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		await Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'manual',
				path: '/tmp/test',
				branch: 'feature',
				baseBranch: 'main',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: true,
			}),
		);
		await flush();

		expect(createWorktreeEffectMock).toHaveBeenCalledWith(
			'/tmp/test',
			'feature',
			'main',
			false,
			false,
			true,
			expect.any(Function),
		);

		unmount();
	});

	it('shows the detach hint and returns to menu on Ctrl+E once core git op is done', async () => {
		let resolveWorktree: (() => void) | undefined;
		let triggerCoreDone: (() => void) | undefined;

		createWorktreeEffectMock.mockImplementation(
			(
				path: string,
				branch: string,
				_baseBranch: string,
				_copy: boolean,
				_claude: boolean,
				_skip?: boolean,
				onCoreDone?: () => void,
			) =>
				Effect.tryPromise({
					try: () =>
						new Promise<CreateWorktreeResult>(resolve => {
							triggerCoreDone = () => onCoreDone?.();
							resolveWorktree = () =>
								resolve({
									worktree: {
										path,
										branch,
										isMainWorktree: false,
										hasSession: false,
									} as Worktree,
								});
						}),
					catch: (error: unknown) => error as never,
				}),
		);

		const {lastFrame, stdin, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		const completePromise = Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'manual',
				path: '/tmp/test',
				branch: 'feature',
				baseBranch: 'main',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: false,
			}),
		);

		await waitForCondition(
			() => lastFrame()?.includes('Creating worktree') ?? false,
		);
		// Before core-done, the hint must NOT be visible.
		expect(lastFrame()).not.toContain('to detach');

		triggerCoreDone?.();
		await waitForCondition(() => lastFrame()?.includes('to detach') ?? false);
		expect(lastFrame()).toContain('worktree ready, hook running in background');

		// Press Ctrl+E (raw control code) to detach.
		stdin.write('');
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);
		expect(lastFrame()).toContain('Menu View');

		// The Effect is still pending — resolve it so the test cleans up cleanly.
		resolveWorktree?.();
		await completePromise;

		unmount();
	});

	it('ignores Ctrl+E during creation before the core git op finishes', async () => {
		let resolveWorktree: (() => void) | undefined;

		createWorktreeEffectMock.mockImplementation((path, branch) =>
			Effect.tryPromise({
				try: () =>
					new Promise<CreateWorktreeResult>(resolve => {
						resolveWorktree = () =>
							resolve({
								worktree: {
									path,
									branch,
									isMainWorktree: false,
									hasSession: false,
								} as Worktree,
							});
					}),
				catch: (error: unknown) => error as never,
			}),
		);

		const {lastFrame, stdin, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		const completePromise = Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'manual',
				path: '/tmp/test',
				branch: 'feature',
				baseBranch: 'main',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: false,
			}),
		);

		await waitForCondition(
			() => lastFrame()?.includes('Creating worktree') ?? false,
		);

		// onCoreDone has NOT been called — Ctrl+E should be ignored.
		stdin.write('');
		await flush(40);
		expect(lastFrame()).toContain('Creating worktree');
		expect(lastFrame()).not.toContain('Menu View');

		resolveWorktree?.();
		await completePromise;

		unmount();
	});

	it('forwards skipHooks=true through deleteWorktreeEffect', async () => {
		const {unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		await Promise.resolve(menuProps!.onMenuAction({type: 'deleteWorktree'}));
		await waitForCondition(() => Boolean(deleteWorktreeProps));

		await Promise.resolve(
			deleteWorktreeProps!.onComplete(['/tmp/test'], true, true),
		);
		await flush();

		expect(deleteWorktreeEffectMock).toHaveBeenCalledWith('/tmp/test', {
			deleteBranch: true,
			skipHooks: true,
			onCoreDone: expect.any(Function),
		});

		unmount();
	});

	it('surfaces multiple background hook failures one at a time in arrival order', async () => {
		const {lastFrame, stdin, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);

		worktreeHookTracker.emit('failure', {
			id: 'wht-1',
			kind: 'post_creation',
			worktreePath: '/tmp/a',
			branch: 'a',
			error: new ProcessError({
				command: 'exit 1',
				exitCode: 1,
				message: 'first failure',
			}),
		});
		worktreeHookTracker.emit('failure', {
			id: 'wht-2',
			kind: 'post_creation',
			worktreePath: '/tmp/b',
			branch: 'b',
			error: new ProcessError({
				command: 'exit 1',
				exitCode: 1,
				message: 'second failure',
			}),
		});

		await waitForCondition(
			() => lastFrame()?.includes('first failure') ?? false,
		);
		expect(lastFrame()).toContain('Post-creation hook failed');
		expect(lastFrame()).not.toContain('second failure');

		// Wait past the canReturnFromHookError grace period before dismissing.
		await flush(120);
		stdin.write('x');

		// Second failure must surface next; the drain effect re-fires once the
		// menu view re-mounts and pulls the queued failure off the front.
		await waitForCondition(
			() => lastFrame()?.includes('second failure') ?? false,
			1000,
		);
		expect(lastFrame()).toContain('Post-creation hook failed');

		await flush(120);
		stdin.write('x');
		await waitForCondition(
			() => lastFrame()?.includes('Menu View') ?? false,
			500,
		);

		unmount();
	});

	it('defers a hook failure raised while on a non-menu view until the user returns to the menu', async () => {
		const {lastFrame, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		// Navigate off the menu to the new-worktree view.
		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));
		await waitForCondition(
			() => lastFrame()?.includes('New Worktree View') ?? false,
		);

		// Emit a failure while a non-menu view is active.
		worktreeHookTracker.emit('failure', {
			id: 'wht-deferred',
			kind: 'post_deletion',
			worktreePath: '/tmp/deferred',
			branch: 'deferred',
			error: new ProcessError({
				command: 'exit 1',
				exitCode: 1,
				message: 'deferred failure',
			}),
		});

		await flush(40);
		// Hook-error view must NOT have surfaced yet; we are still on new-worktree.
		expect(lastFrame()).not.toContain('Worktree hook error');
		expect(lastFrame()).toContain('New Worktree View');

		// Return to menu via cancel; the queued failure should now surface.
		await Promise.resolve(newWorktreeProps!.onCancel());
		await waitForCondition(
			() => lastFrame()?.includes('Worktree hook error') ?? false,
		);
		expect(lastFrame()).toContain('Post-deletion hook failed');
		expect(lastFrame()).toContain('deferred failure');

		unmount();
	});

	it('does not register a tracker entry when skipHooks=true on creation or deletion', async () => {
		const {lastFrame, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		// Creation with skipHooks=true.
		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		await Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'manual',
				path: '/tmp/skip-create',
				branch: 'skip-create',
				baseBranch: 'main',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: true,
			}),
		);
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);

		expect(worktreeHookTracker.inFlightCount()).toBe(0);
		expect(runPostCreationHookEffectMock).not.toHaveBeenCalled();

		// Deletion with skipHooks=true.
		await Promise.resolve(menuProps!.onMenuAction({type: 'deleteWorktree'}));
		await waitForCondition(() => Boolean(deleteWorktreeProps));

		await Promise.resolve(
			deleteWorktreeProps!.onComplete(['/tmp/skip-delete'], true, true),
		);
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);

		expect(worktreeHookTracker.inFlightCount()).toBe(0);
		expect(runPostDeletionHookEffectMock).not.toHaveBeenCalled();

		unmount();
	});

	it('detaches via Ctrl+E without aborting the in-flight Effect, and the post-creation hook still schedules', async () => {
		let resolveCreate: (() => void) | undefined;

		createWorktreeEffectMock.mockImplementation(
			(
				path: string,
				branch: string,
				_baseBranch: string,
				_copy: boolean,
				_claude: boolean,
				_skip?: boolean,
				onCoreDone?: () => void,
			) =>
				Effect.tryPromise({
					try: () =>
						new Promise<CreateWorktreeResult>(resolve => {
							// Signal core git op done immediately so the detach hint shows.
							onCoreDone?.();
							resolveCreate = () =>
								resolve({
									worktree: {
										path,
										branch,
										isMainWorktree: false,
										hasSession: false,
									} as Worktree,
								});
						}),
					catch: (error: unknown) => error as never,
				}),
		);

		const {lastFrame, stdin, unmount} = render(<App version="test" />);
		await waitForCondition(() => Boolean(menuProps));

		await Promise.resolve(menuProps!.onMenuAction({type: 'newWorktree'}));
		await waitForCondition(() => Boolean(newWorktreeProps));

		const completePromise = Promise.resolve(
			newWorktreeProps!.onComplete({
				creationMode: 'manual',
				path: '/tmp/detach-create',
				branch: 'detach-create',
				baseBranch: 'main',
				copySessionData: false,
				copyClaudeDirectory: false,
				skipHooks: false,
			}),
		);

		// Wait for the detach hint indicating core-done milestone.
		await waitForCondition(() => lastFrame()?.includes('to detach') ?? false);

		// Send Ctrl+E to detach.
		stdin.write('\x05');
		await waitForCondition(() => lastFrame()?.includes('Menu View') ?? false);
		expect(lastFrame()).toContain('Menu View');

		// The Effect was NOT aborted — resolve it now and the tail of phase 1
		// should still schedule the post-creation hook in the background.
		resolveCreate?.();
		await completePromise;

		await waitForCondition(
			() => runPostCreationHookEffectMock.mock.calls.length > 0,
			500,
		);
		expect(runPostCreationHookEffectMock).toHaveBeenCalled();

		unmount();
	});

	it('shows devcontainer spinner while creating a session with config', async () => {
		let resolveSession: ((session: typeof mockSession) => void) | undefined;

		const {lastFrame, unmount} = render(
			<App
				version="test"
				devcontainerConfig={
					{
						upCommand: 'podman up',
						execCommand: 'podman exec',
					} satisfies DevcontainerConfig
				}
			/>,
		);
		await waitForCondition(() => Boolean(menuProps));

		expect(menuProps).toBeDefined();
		expect(sessionManagers).toHaveLength(1);

		const sessionManager = sessionManagers[0]!;

		sessionManager.createSessionWithDevcontainerEffect.mockImplementation(() =>
			Effect.tryPromise({
				try: () =>
					new Promise(resolve => {
						resolveSession = resolve;
					}),
				catch: (error: unknown) => error as never,
			}),
		);

		const menu = menuProps!;
		const selectPromise = Promise.resolve(
			menu.onMenuAction({
				type: 'selectWorktree',
				worktree: {
					path: '/project/worktree',
					branch: 'feature',
					isMainWorktree: false,
					hasSession: false,
				},
			}),
		);
		await flush();

		expect(lastFrame()).toContain(
			'Starting devcontainer (this may take a moment)...',
		);

		resolveSession?.(mockSession);
		await selectPromise;
		await flush(20);

		expect(lastFrame()).toContain('Session View');
		expect(sessionProps?.session).toEqual(mockSession);

		unmount();
	});
});
