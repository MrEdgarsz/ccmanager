import React, {useState, useEffect} from 'react';
import {Box, Text, useInput, type Key} from 'ink';
import SelectInput from 'ink-select-input';
import {shortcutManager} from '../services/shortcutManager.js';
import Confirmation from './Confirmation.js';
import {hasUncommittedChanges} from '../utils/gitUtils.js';

interface DeleteConfirmationProps {
	worktrees: Array<{path: string; branch?: string}>;
	onConfirm: (deleteBranch: boolean, skipHooks: boolean) => void;
	onCancel: () => void;
}

const DeleteConfirmation: React.FC<DeleteConfirmationProps> = ({
	worktrees,
	onConfirm,
	onCancel,
}) => {
	// Check if any worktrees have branches
	const hasAnyBranches = worktrees.some(wt => wt.branch);

	const [deleteBranch, setDeleteBranch] = useState(true);
	const [skipHooks, setSkipHooks] = useState(false);
	const [view, setView] = useState<
		| 'checking-uncommitted'
		| 'uncommitted-warning'
		| 'options'
		| 'skip-hooks'
		| 'confirm'
	>('checking-uncommitted');
	const [focusedOption, setFocusedOption] = useState<
		'deleteBranch' | 'keepBranch'
	>(deleteBranch ? 'deleteBranch' : 'keepBranch');
	const [worktreesWithChanges, setWorktreesWithChanges] = useState<
		Array<{path: string; branch?: string}>
	>([]);

	// Check for uncommitted changes on mount
	useEffect(() => {
		const checkUncommittedChanges = () => {
			const withChanges = worktrees.filter(wt =>
				hasUncommittedChanges(wt.path),
			);
			setWorktreesWithChanges(withChanges);

			if (withChanges.length > 0) {
				setView('uncommitted-warning');
			} else if (hasAnyBranches) {
				setView('options');
			} else {
				setView('skip-hooks');
			}
		};

		checkUncommittedChanges();
	}, [worktrees, hasAnyBranches]);

	// Menu items for branch options
	const branchOptions = [
		{
			label: `${deleteBranch ? '(•)' : '( )'} Delete the branches too`,
			value: 'deleteBranch',
		},
		{
			label: `${!deleteBranch ? '(•)' : '( )'} Keep the branches`,
			value: 'keepBranch',
		},
	];

	const handleBranchSelect = (item: {value: string}) => {
		// Don't toggle on Enter - only update focused option
		setFocusedOption(item.value as 'deleteBranch' | 'keepBranch');
	};

	const handleActionSelect = (value: string) => {
		if (value === 'confirm') {
			onConfirm(deleteBranch, skipHooks);
		} else {
			onCancel();
		}
	};

	// Handle keyboard input for branch options view
	const handleBranchOptionsInput = (input: string, key: Key): boolean => {
		if (key['return']) {
			// Move to skip-hooks view when Enter is pressed
			setView('skip-hooks');
			return true;
		} else if (input === ' ') {
			// Toggle selection on space for radio buttons
			if (focusedOption === 'deleteBranch') {
				setDeleteBranch(true);
			} else {
				setDeleteBranch(false);
			}
			return true;
		}
		return false;
	};

	const handleSkipHooksSelect = (value: string) => {
		setSkipHooks(value === 'skip');
		setView('confirm');
	};

	useInput((input, key) => {
		if (view === 'uncommitted-warning') {
			if (shortcutManager.matchesShortcut('cancel', input, key)) {
				onCancel();
			}
		} else if (hasAnyBranches && view === 'options') {
			if (handleBranchOptionsInput(input, key)) {
				return;
			}
			if (shortcutManager.matchesShortcut('cancel', input, key)) {
				onCancel();
			}
		}
	});

	// Title component
	const title = (
		<Text bold color="red">
			⚠️ Delete Confirmation
		</Text>
	);

	// Message component
	const message = (
		<Box flexDirection="column">
			<Text>You are about to delete the following worktrees:</Text>
			{worktrees.length <= 10 ? (
				worktrees.map(wt => (
					<Text key={wt.path} color="red">
						• {wt.branch ? wt.branch.replace('refs/heads/', '') : 'detached'} (
						{wt.path})
					</Text>
				))
			) : (
				<>
					{worktrees.slice(0, 8).map(wt => (
						<Text key={wt.path} color="red">
							• {wt.branch ? wt.branch.replace('refs/heads/', '') : 'detached'}{' '}
							({wt.path})
						</Text>
					))}
					<Text color="red" dimColor>
						... and {worktrees.length - 8} more worktrees
					</Text>
				</>
			)}
		</Box>
	);

	// Loading state while checking uncommitted changes
	if (view === 'checking-uncommitted') {
		return (
			<Box flexDirection="column">
				<Text color="cyan">Checking for uncommitted changes...</Text>
			</Box>
		);
	}

	// Uncommitted changes warning view
	if (view === 'uncommitted-warning') {
		const warningTitle = (
			<Text bold color="yellow">
				⚠️ Warning: Uncommitted Changes
			</Text>
		);

		const warningMessage = (
			<Box flexDirection="column">
				<Text>
					The following worktrees have uncommitted changes that will be lost:
				</Text>
				{worktreesWithChanges.length <= 10 ? (
					worktreesWithChanges.map(wt => (
						<Text key={wt.path} color="yellow">
							• {wt.branch ? wt.branch.replace('refs/heads/', '') : 'detached'}{' '}
							({wt.path})
						</Text>
					))
				) : (
					<>
						{worktreesWithChanges.slice(0, 8).map(wt => (
							<Text key={wt.path} color="yellow">
								•{' '}
								{wt.branch ? wt.branch.replace('refs/heads/', '') : 'detached'}{' '}
								({wt.path})
							</Text>
						))}
						<Text color="yellow" dimColor>
							... and {worktreesWithChanges.length - 8} more worktrees
						</Text>
					</>
				)}
				<Box marginTop={1}>
					<Text>Do you want to continue?</Text>
				</Box>
			</Box>
		);

		const warningHint = (
			<Text dimColor>
				Use ↑↓/j/k to navigate, Enter to select,{' '}
				{shortcutManager.getShortcutDisplay('cancel')} to cancel
			</Text>
		);

		const handleWarningSelect = (value: string) => {
			if (value === 'yes') {
				if (hasAnyBranches) {
					setView('options');
				} else {
					setView('skip-hooks');
				}
			} else {
				onCancel();
			}
		};

		return (
			<Confirmation
				title={warningTitle}
				message={warningMessage}
				options={[
					{label: 'Yes', value: 'yes', color: 'green'},
					{label: 'No', value: 'no', color: 'red'},
				]}
				onSelect={handleWarningSelect}
				initialIndex={1} // Default to No for safety
				hint={warningHint}
				onCancel={onCancel}
			/>
		);
	}

	if (hasAnyBranches && view === 'options') {
		return (
			<Box flexDirection="column">
				{title}
				<Box marginTop={1} marginBottom={1}>
					{message}
				</Box>

				<Box marginBottom={1} flexDirection="column">
					<Text bold>What do you want to do with the associated branches?</Text>
					<Box marginTop={1}>
						<SelectInput
							items={branchOptions}
							onSelect={handleBranchSelect}
							onHighlight={(item: {value: string}) => {
								setFocusedOption(item.value as 'deleteBranch' | 'keepBranch');
							}}
							initialIndex={deleteBranch ? 0 : 1}
							indicatorComponent={({isSelected}) => (
								<Text color={isSelected ? 'red' : undefined}>
									{isSelected ? '>' : ' '}
								</Text>
							)}
							itemComponent={({isSelected, label}) => (
								<Text
									color={isSelected ? 'red' : undefined}
									inverse={isSelected}
								>
									{label}
								</Text>
							)}
						/>
					</Box>
				</Box>

				<Box marginTop={1}>
					<Text dimColor>
						Use ↑↓/j/k to navigate, Space to toggle, Enter to continue,{' '}
						{shortcutManager.getShortcutDisplay('cancel')} to cancel
					</Text>
				</Box>
			</Box>
		);
	}

	if (view === 'skip-hooks') {
		const skipHooksTitle = (
			<Text bold color="red">
				⚠️ Delete Confirmation
			</Text>
		);

		const skipHooksHint = (
			<Text dimColor>
				Use ↑↓/j/k to navigate, Enter to select,{' '}
				{shortcutManager.getShortcutDisplay('cancel')} to cancel
			</Text>
		);

		const skipHooksMessage = (
			<Box flexDirection="column">
				<Text>Run worktree hooks for this deletion?</Text>
				<Box marginTop={1}>
					<Text dimColor>
						Choose &quot;No&quot; to skip pre_deletion and post_deletion hooks
						for this deletion only. Useful when hooks are slow or you want a
						quick teardown.
					</Text>
				</Box>
			</Box>
		);

		return (
			<Confirmation
				title={skipHooksTitle}
				message={skipHooksMessage}
				options={[
					{label: 'Yes, run hooks', value: 'run', color: 'green'},
					{label: 'No, skip hooks', value: 'skip', color: 'yellow'},
				]}
				onSelect={handleSkipHooksSelect}
				initialIndex={skipHooks ? 1 : 0}
				hint={skipHooksHint}
				onCancel={onCancel}
				onEscape={hasAnyBranches ? () => setView('options') : undefined}
			/>
		);
	}

	// Confirmation view (either after selecting branch option or if no branches)
	const confirmHint = (
		<Text dimColor>
			Use ↑↓/j/k to navigate, Enter to select,{' '}
			{shortcutManager.getShortcutDisplay('cancel')} to cancel
		</Text>
	);

	const confirmMessage = (
		<Box flexDirection="column">
			{message}
			{hasAnyBranches && view === 'confirm' && (
				<Box marginTop={1} flexDirection="column">
					<Text bold>Branch option selected:</Text>
					<Text color="yellow">
						{deleteBranch ? '✓ Delete the branches too' : '✓ Keep the branches'}
					</Text>
				</Box>
			)}
			{view === 'confirm' && (
				<Box marginTop={1} flexDirection="column">
					<Text bold>Hook option selected:</Text>
					<Text color="yellow">
						{skipHooks ? '✓ Skip worktree hooks' : '✓ Run worktree hooks'}
					</Text>
				</Box>
			)}
		</Box>
	);

	return (
		<Confirmation
			title={title}
			message={confirmMessage}
			options={[
				{label: 'Confirm', value: 'confirm', color: 'green'},
				{label: 'Cancel', value: 'cancel', color: 'red'},
			]}
			onSelect={handleActionSelect}
			initialIndex={1} // Default to Cancel for safety
			hint={confirmHint}
			onCancel={onCancel}
			onEscape={view === 'confirm' ? () => setView('skip-hooks') : undefined}
		/>
	);
};

export default DeleteConfirmation;
