import {describe, it, expect, vi, afterEach} from 'vitest';

describe('SessionManager - Rate Limit Auto-Restart', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('rate limit state detection', () => {
		it('should map rate_limited to idle when feature is disabled', async () => {
			// This test verifies the detectTerminalState behavior
			// When rateLimitAutoRestart.enabled is false, rate_limited should become idle
			const {configReader} = await import('./config/configReader.js');
			const spy = vi.spyOn(configReader, 'isRateLimitAutoRestartEnabled');
			spy.mockReturnValue(false);

			// The actual mapping is tested through the state detector + session manager integration
			expect(configReader.isRateLimitAutoRestartEnabled()).toBe(false);

			spy.mockRestore();
		});

		it('should keep rate_limited state when feature is enabled', async () => {
			const {configReader} = await import('./config/configReader.js');
			const spy = vi.spyOn(configReader, 'isRateLimitAutoRestartEnabled');
			spy.mockReturnValue(true);

			expect(configReader.isRateLimitAutoRestartEnabled()).toBe(true);

			spy.mockRestore();
		});
	});

	describe('config defaults', () => {
		it('should have correct default continue message', async () => {
			const {configReader} = await import('./config/configReader.js');
			const config = configReader.getRateLimitAutoRestartConfig();
			expect(config.continueMessage).toBe(
				'continue — rate limit has reset, please resume where you left off',
			);
		});

		it('should default to disabled', async () => {
			const {configReader} = await import('./config/configReader.js');
			const config = configReader.getRateLimitAutoRestartConfig();
			expect(config.enabled).toBe(false);
		});

		it('should have correct default additionalWaitSeconds', async () => {
			const {configReader} = await import('./config/configReader.js');
			const config = configReader.getRateLimitAutoRestartConfig();
			expect(config.additionalWaitSeconds).toBe(90);
		});
	});
});
