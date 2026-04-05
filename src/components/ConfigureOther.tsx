import React, {useState} from 'react';
import {Box, Text, useInput} from 'ink';
import SelectInput from 'ink-select-input';
import {useConfigEditor} from '../contexts/ConfigEditorContext.js';
import {shortcutManager} from '../services/shortcutManager.js';
import {DEFAULT_TIMEOUT_SECONDS} from '../constants/autoApproval.js';
import ConfigureCustomCommand from './ConfigureCustomCommand.js';
import ConfigureTimeout from './ConfigureTimeout.js';
import CustomCommandSummary from './CustomCommandSummary.js';
import TextInputWrapper from './TextInputWrapper.js';

interface ConfigureOtherProps {
	onComplete: () => void;
}

interface MenuItem {
	label: string;
	value: string;
}

type OtherView =
	| 'main'
	| 'customCommand'
	| 'timeout'
	| 'continueMessage'
	| 'additionalWaitSeconds';

const ConfigureOther: React.FC<ConfigureOtherProps> = ({onComplete}) => {
	const configEditor = useConfigEditor();
	const scope = configEditor.getScope();

	// Get initial auto-approval config based on scope
	const autoApprovalConfig = configEditor.getAutoApprovalConfig()!;
	const rateLimitConfig = configEditor.getRateLimitAutoRestartConfig();
	const [view, setView] = useState<OtherView>('main');
	const [autoApprovalEnabled, setAutoApprovalEnabled] = useState(
		autoApprovalConfig.enabled,
	);
	const [customCommand, setCustomCommand] = useState(
		autoApprovalConfig.customCommand ?? '',
	);
	const [customCommandDraft, setCustomCommandDraft] = useState(customCommand);
	const [timeout, setTimeout] = useState(
		autoApprovalConfig.timeout ?? DEFAULT_TIMEOUT_SECONDS,
	);
	const [timeoutDraft, setTimeoutDraft] = useState(timeout);
	const [clearHistoryOnClear, setClearHistoryOnClear] = useState(
		autoApprovalConfig.clearHistoryOnClear ?? false,
	);
	const [rateLimitEnabled, setRateLimitEnabled] = useState(
		rateLimitConfig?.enabled ?? false,
	);
	const [continueMessage, setContinueMessage] = useState(
		rateLimitConfig?.continueMessage ?? '',
	);
	const [continueMessageDraft, setContinueMessageDraft] =
		useState(continueMessage);
	const [additionalWaitSeconds, setAdditionalWaitSeconds] = useState(
		rateLimitConfig?.additionalWaitSeconds ?? 90,
	);
	const [additionalWaitSecondsDraft, setAdditionalWaitSecondsDraft] = useState(
		additionalWaitSeconds,
	);

	// Show if inheriting from global (for project scope)
	const isInheriting =
		scope === 'project' && !configEditor.hasProjectOverride('autoApproval');

	useInput((input, key) => {
		if (shortcutManager.matchesShortcut('cancel', input, key)) {
			if (view === 'customCommand') {
				setCustomCommandDraft(customCommand);
				setView('main');
				return;
			}
			if (view === 'continueMessage') {
				setContinueMessageDraft(continueMessage);
				setView('main');
				return;
			}
			if (view === 'timeout') {
				setTimeoutDraft(timeout);
				setView('main');
				return;
			}
			if (view === 'additionalWaitSeconds') {
				setAdditionalWaitSecondsDraft(additionalWaitSeconds);
				setView('main');
				return;
			}
			onComplete();
		}
	});

	const menuItems: MenuItem[] = [
		{
			label: `Auto Approval (experimental): ${autoApprovalEnabled ? '✅ Enabled' : '❌ Disabled'}`,
			value: 'toggleAutoApproval',
		},
		{
			label: '✏️  Edit Custom Command',
			value: 'customCommand',
		},
		{
			label: `⏱️  Set Timeout (${timeout}s)`,
			value: 'timeout',
		},
		{
			label: `Clear History on Screen Clear: ${clearHistoryOnClear ? '✅ Enabled' : '❌ Disabled'}`,
			value: 'toggleClearHistory',
		},
		{
			label: `Rate Limit Auto-Restart: ${rateLimitEnabled ? '✅ Enabled' : '❌ Disabled'}`,
			value: 'toggleRateLimit',
		},
		{
			label: '✏️  Edit Continue Message',
			value: 'continueMessage',
		},
		{
			label: `⏱️  Additional Wait (${additionalWaitSeconds}s)`,
			value: 'additionalWaitSeconds',
		},
		{
			label: '💾 Save Changes',
			value: 'save',
		},
		{
			label: '← Cancel',
			value: 'cancel',
		},
	];

	const handleSelect = (item: MenuItem) => {
		switch (item.value) {
			case 'toggleAutoApproval':
				setAutoApprovalEnabled(!autoApprovalEnabled);
				break;
			case 'customCommand':
				setCustomCommandDraft(customCommand);
				setView('customCommand');
				break;
			case 'timeout':
				setTimeoutDraft(timeout);
				setView('timeout');
				break;
			case 'toggleClearHistory':
				setClearHistoryOnClear(!clearHistoryOnClear);
				break;
			case 'toggleRateLimit':
				setRateLimitEnabled(!rateLimitEnabled);
				break;
			case 'continueMessage':
				setContinueMessageDraft(continueMessage);
				setView('continueMessage');
				break;
			case 'additionalWaitSeconds':
				setAdditionalWaitSecondsDraft(additionalWaitSeconds);
				setView('additionalWaitSeconds');
				break;
			case 'save':
				configEditor.setAutoApprovalConfig({
					enabled: autoApprovalEnabled,
					customCommand: customCommand.trim() || undefined,
					timeout,
					clearHistoryOnClear,
				});
				configEditor.setRateLimitAutoRestartConfig({
					enabled: rateLimitEnabled,
					continueMessage: continueMessage.trim() || undefined,
					additionalWaitSeconds,
				});
				onComplete();
				break;
			case 'cancel':
				onComplete();
				break;
			default:
				break;
		}
	};

	if (view === 'customCommand') {
		return (
			<ConfigureCustomCommand
				value={customCommandDraft}
				onChange={setCustomCommandDraft}
				onCancel={() => {
					setCustomCommandDraft(customCommand);
					setView('main');
				}}
				onSubmit={value => {
					setCustomCommand(value);
					setView('main');
				}}
			/>
		);
	}

	if (view === 'continueMessage') {
		return (
			<Box flexDirection="column">
				<Box marginBottom={1}>
					<Text bold color="green">
						Continue Message
					</Text>
				</Box>

				<Box marginBottom={1}>
					<Text>
						Enter the message to send after rate limit resets (leave empty for
						default):
					</Text>
				</Box>

				<Box marginBottom={1}>
					<TextInputWrapper
						value={continueMessageDraft}
						onChange={setContinueMessageDraft}
						onSubmit={value => {
							setContinueMessage(value);
							setView('main');
						}}
						placeholder="e.g. Continue where you left off"
						focus
					/>
				</Box>

				<Box>
					<Text dimColor>
						Press Enter to save, {shortcutManager.getShortcutDisplay('cancel')}{' '}
						to go back
					</Text>
				</Box>
			</Box>
		);
	}

	if (view === 'additionalWaitSeconds') {
		return (
			<ConfigureTimeout
				value={additionalWaitSecondsDraft}
				onChange={setAdditionalWaitSecondsDraft}
				onCancel={() => {
					setAdditionalWaitSecondsDraft(additionalWaitSeconds);
					setView('main');
				}}
				onSubmit={value => {
					setAdditionalWaitSeconds(value);
					setView('main');
				}}
			/>
		);
	}

	if (view === 'timeout') {
		return (
			<ConfigureTimeout
				value={timeoutDraft}
				onChange={setTimeoutDraft}
				onCancel={() => {
					setTimeoutDraft(timeout);
					setView('main');
				}}
				onSubmit={value => {
					setTimeout(value);
					setView('main');
				}}
			/>
		);
	}

	const scopeLabel = scope === 'project' ? 'Project' : 'Global';

	return (
		<Box flexDirection="column">
			<Box marginBottom={1}>
				<Text bold color="green">
					Other & Experimental Settings ({scopeLabel})
				</Text>
			</Box>

			{isInheriting && (
				<Box marginBottom={1}>
					<Text backgroundColor="cyan" color="black">
						{' '}
						📋 Inheriting from global configuration{' '}
					</Text>
				</Box>
			)}

			<Box marginBottom={1}>
				<Text dimColor>
					Toggle experimental capabilities and other miscellaneous options.
				</Text>
			</Box>

			<CustomCommandSummary command={customCommand} />

			<SelectInput items={menuItems} onSelect={handleSelect} isFocused />

			<Box marginTop={1}>
				<Text dimColor>
					Press {shortcutManager.getShortcutDisplay('cancel')} to return without
					saving
				</Text>
			</Box>
		</Box>
	);
};

export default ConfigureOther;
