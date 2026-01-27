/**
 * Unit tests for AIService
 * Focus: JSON extraction, storage operations, context building
 */

import { AIService } from '../../src/services/aiService';
import { Services, WhyProfile, IkigaiProfile, ChatMessage } from '../../src/types';

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => store[key] || null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
    clear: jest.fn(() => {
      store = {};
    }),
    get length() {
      return Object.keys(store).length;
    },
    key: jest.fn((index: number) => Object.keys(store)[index] || null),
  };
})();

Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Create mock services
const createMockServices = (): Services => ({
  api: {
    get: jest.fn().mockResolvedValue({}),
    post: jest.fn().mockResolvedValue({}),
  },
  theme: {
    getCurrentTheme: jest.fn().mockReturnValue('dark'),
    addThemeChangeListener: jest.fn(),
    removeThemeChangeListener: jest.fn(),
  },
});

describe('AIService', () => {
  let service: AIService;
  let mockServices: Services;

  beforeEach(() => {
    jest.clearAllMocks();
    localStorageMock.clear();
    mockServices = createMockServices();
    service = new AIService(mockServices);
  });

  // ===========================================================================
  // extractValidJson Tests
  // ===========================================================================

  describe('extractValidJson', () => {
    // Access private method for testing
    const callExtractValidJson = (service: AIService, response: string) => {
      return (service as any).extractValidJson(response);
    };

    it('should extract JSON from code blocks', () => {
      const response = 'Here is the data:\n```json\n{"name": "test", "value": 123}\n```\nDone.';
      const result = callExtractValidJson(service, response);
      expect(result).toEqual({ name: 'test', value: 123 });
    });

    it('should extract JSON from code blocks without language specifier', () => {
      const response = '```\n{"items": ["a", "b", "c"]}\n```';
      const result = callExtractValidJson(service, response);
      expect(result).toEqual({ items: ['a', 'b', 'c'] });
    });

    it('should extract JSON with surrounding text', () => {
      const response = 'The analysis shows: {"result": "success", "score": 95} and that concludes the evaluation.';
      const result = callExtractValidJson(service, response);
      expect(result).toEqual({ result: 'success', score: 95 });
    });

    it('should handle multiline JSON', () => {
      const response = `Here is the structured data:
{
  "love": {
    "bullets": ["creativity", "helping others"],
    "summary": "Loves creative work"
  },
  "key_insights": ["insight1", "insight2"]
}
That's the summary.`;
      const result = callExtractValidJson(service, response);
      expect(result).toEqual({
        love: {
          bullets: ['creativity', 'helping others'],
          summary: 'Loves creative work',
        },
        key_insights: ['insight1', 'insight2'],
      });
    });

    it('should handle nested objects', () => {
      const response = '{"outer": {"inner": {"deep": "value"}}}';
      const result = callExtractValidJson(service, response);
      expect(result).toEqual({ outer: { inner: { deep: 'value' } } });
    });

    it('should prefer last valid JSON when multiple objects exist', () => {
      const response = '{"first": 1} some text {"second": 2}';
      const result = callExtractValidJson(service, response);
      // Should try last first, so expect second
      expect(result).toEqual({ second: 2 });
    });

    it('should return null for empty response', () => {
      expect(callExtractValidJson(service, '')).toBeNull();
      expect(callExtractValidJson(service, null as any)).toBeNull();
    });

    it('should return null for response without JSON', () => {
      const response = 'This is just plain text without any JSON data.';
      expect(callExtractValidJson(service, response)).toBeNull();
    });

    it('should handle malformed JSON gracefully', () => {
      const response = '{"incomplete": "json"';
      expect(callExtractValidJson(service, response)).toBeNull();
    });

    it('should extract JSON with arrays', () => {
      const response = '{"items": [1, 2, 3], "nested": [{"a": 1}, {"b": 2}]}';
      const result = callExtractValidJson(service, response);
      expect(result).toEqual({
        items: [1, 2, 3],
        nested: [{ a: 1 }, { b: 2 }],
      });
    });

    it('should handle JSON with special characters in strings', () => {
      const response = '{"message": "Hello \\"world\\"!", "path": "C:\\\\Users"}';
      const result = callExtractValidJson(service, response);
      expect(result).toEqual({
        message: 'Hello "world"!',
        path: 'C:\\Users',
      });
    });

    it('should extract balanced braces even with text inside', () => {
      const response = 'Result: {"data": {"key": "value with {braces} inside"}}';
      const result = callExtractValidJson(service, response);
      expect(result).toEqual({ data: { key: 'value with {braces} inside' } });
    });
  });

  // ===========================================================================
  // Storage Tests
  // ===========================================================================

  describe('localStorage operations', () => {
    const callSaveToLocalStorage = (service: AIService, key: string, data: any) => {
      return (service as any).saveToLocalStorage(key, data);
    };

    const callLoadFromLocalStorage = (service: AIService, key: string) => {
      return (service as any).loadFromLocalStorage(key);
    };

    const callRemoveFromLocalStorage = (service: AIService, key: string) => {
      return (service as any).removeFromLocalStorage(key);
    };

    it('should save data to localStorage', () => {
      const testData = { name: 'test', value: 123 };
      callSaveToLocalStorage(service, 'test_key', testData);

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'test_key',
        JSON.stringify(testData)
      );
    });

    it('should load data from localStorage', () => {
      const testData = { name: 'test', value: 123 };
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(testData));

      const result = callLoadFromLocalStorage(service, 'test_key');
      expect(result).toEqual(testData);
    });

    it('should return null for missing key', () => {
      localStorageMock.getItem.mockReturnValueOnce(null);

      const result = callLoadFromLocalStorage(service, 'nonexistent');
      expect(result).toBeNull();
    });

    it('should handle corrupted JSON gracefully', () => {
      localStorageMock.getItem.mockReturnValueOnce('not valid json {{{');

      const result = callLoadFromLocalStorage(service, 'corrupted');
      expect(result).toBeNull();
    });

    it('should remove data from localStorage', () => {
      callRemoveFromLocalStorage(service, 'test_key');

      expect(localStorageMock.removeItem).toHaveBeenCalledWith('test_key');
    });

    it('should throw error when save fails', () => {
      const error = new Error('QuotaExceeded');
      localStorageMock.setItem.mockImplementationOnce(() => {
        throw error;
      });

      expect(() => {
        callSaveToLocalStorage(service, 'test_key', { data: 'x'.repeat(10000) });
      }).toThrow('Failed to save data: QuotaExceeded');
    });
  });

  // ===========================================================================
  // extractTextFromResponse Tests
  // ===========================================================================

  describe('extractTextFromResponse', () => {
    const callExtractText = (service: AIService, data: any) => {
      return (service as any).extractTextFromResponse(data);
    };

    it('should return string data directly', () => {
      expect(callExtractText(service, 'Hello world')).toBe('Hello world');
    });

    it('should extract from .text property', () => {
      expect(callExtractText(service, { text: 'From text' })).toBe('From text');
    });

    it('should extract from .content property', () => {
      expect(callExtractText(service, { content: 'From content' })).toBe('From content');
    });

    it('should extract from .response property', () => {
      expect(callExtractText(service, { response: 'From response' })).toBe('From response');
    });

    it('should extract from .message.content (OpenAI format)', () => {
      expect(callExtractText(service, { message: { content: 'OpenAI style' } })).toBe('OpenAI style');
    });

    it('should extract from .choices[0].message.content (ChatGPT format)', () => {
      const data = { choices: [{ message: { content: 'ChatGPT response' } }] };
      expect(callExtractText(service, data)).toBe('ChatGPT response');
    });

    it('should extract from .choices[0].delta.content (streaming format)', () => {
      const data = { choices: [{ delta: { content: 'Streaming chunk' } }] };
      expect(callExtractText(service, data)).toBe('Streaming chunk');
    });

    it('should return empty string for null/undefined', () => {
      expect(callExtractText(service, null)).toBe('');
      expect(callExtractText(service, undefined)).toBe('');
    });

    it('should return empty string for unrecognized format', () => {
      expect(callExtractText(service, { unknown: 'format' })).toBe('');
      expect(callExtractText(service, { choices: [] })).toBe('');
    });
  });

  // ===========================================================================
  // Context Building Tests
  // ===========================================================================

  describe('buildFullContext', () => {
    it('should convert messages to role-content format', () => {
      const messages = [
        { sender: 'user', content: 'Hello' },
        { sender: 'coach', content: 'Hi there!' },
        { sender: 'user', content: 'How are you?' },
      ];

      const result = service.buildFullContext(messages);

      expect(result).toEqual([
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hi there!' },
        { role: 'user', content: 'How are you?' },
      ]);
    });

    it('should handle empty messages array', () => {
      expect(service.buildFullContext([])).toEqual([]);
    });
  });

  describe('buildPhaseContext', () => {
    it('should filter messages by phase', () => {
      const messages: ChatMessage[] = [
        { id: '1', sender: 'user', content: 'Phase 1 msg', timestamp: '', phase: 'phase1_love' },
        { id: '2', sender: 'coach', content: 'Phase 1 response', timestamp: '', phase: 'phase1_love' },
        { id: '3', sender: 'user', content: 'Phase 2 msg', timestamp: '', phase: 'phase2_good_at' },
        { id: '4', sender: 'user', content: 'Another Phase 1', timestamp: '', phase: 'phase1_love' },
      ];

      const result = service.buildPhaseContext(messages, 'phase1_love');

      expect(result).toHaveLength(3);
      expect(result).toEqual([
        { role: 'user', content: 'Phase 1 msg' },
        { role: 'assistant', content: 'Phase 1 response' },
        { role: 'user', content: 'Another Phase 1' },
      ]);
    });

    it('should return empty array when no messages match phase', () => {
      const messages: ChatMessage[] = [
        { id: '1', sender: 'user', content: 'Test', timestamp: '', phase: 'phase1_love' },
      ];

      const result = service.buildPhaseContext(messages, 'phase3_world');
      expect(result).toEqual([]);
    });
  });

  // ===========================================================================
  // Profile Summary Tests
  // ===========================================================================

  describe('getWhyProfileSummaries', () => {
    it('should create summaries from profiles', () => {
      const profiles: WhyProfile[] = [
        {
          id: 'why_1',
          name: 'My Why',
          createdAt: '2026-01-26T12:00:00Z',
          summary: 'Summary text',
          patterns: 'Patterns text',
          whyStatement: 'To help others so that they grow',
          whyExplanation: 'Explanation',
          whatYouLove: ['creativity', 'helping', 'learning'],
          whatYouAreGoodAt: ['teaching', 'writing'],
          modelUsed: 'llama3.1:8b',
          exchangeCount: 12,
        },
      ];

      const summaries = service.getWhyProfileSummaries(profiles);

      expect(summaries).toHaveLength(1);
      expect(summaries[0]).toEqual({
        id: 'why_1',
        name: 'My Why',
        whyStatement: 'To help others so that they grow',
        createdAt: '2026-01-26T12:00:00Z',
        loveCount: 3,
        goodAtCount: 2,
      });
    });

    it('should handle profiles with missing arrays', () => {
      const profiles: WhyProfile[] = [
        {
          id: 'why_2',
          name: 'Incomplete',
          createdAt: '2026-01-26T12:00:00Z',
          summary: '',
          patterns: '',
          whyStatement: 'Test',
          whyExplanation: '',
          whatYouLove: undefined as any,
          whatYouAreGoodAt: null as any,
          modelUsed: 'test',
          exchangeCount: 12,
        },
      ];

      const summaries = service.getWhyProfileSummaries(profiles);

      expect(summaries[0].loveCount).toBe(0);
      expect(summaries[0].goodAtCount).toBe(0);
    });
  });

  describe('getIkigaiProfileSummaries', () => {
    it('should create summaries from Ikigai profiles', () => {
      const profiles: IkigaiProfile[] = [
        {
          id: 'ikigai_1',
          name: 'My Ikigai',
          createdAt: '2026-01-26T12:00:00Z',
          whyStatement: 'To create so that others benefit',
          love: { bullets: [], summary: '' },
          goodAt: { bullets: [], summary: '' },
          worldNeeds: { bullets: [], summary: '' },
          paidFor: { bullets: [], summary: '' },
          overlaps: {
            mission: { bullets: [], summary: '' },
            profession: { bullets: [], summary: '' },
            vocation: { bullets: [], summary: '' },
            passion: { bullets: [], summary: '' },
          },
          keyPatterns: [],
          autoFilledPhases: { phase1_love: false, phase2_good_at: false },
          isComplete: true,
        },
      ];

      const summaries = service.getIkigaiProfileSummaries(profiles);

      expect(summaries).toHaveLength(1);
      expect(summaries[0]).toEqual({
        id: 'ikigai_1',
        name: 'My Ikigai',
        whyStatement: 'To create so that others benefit',
        isComplete: true,
        createdAt: '2026-01-26T12:00:00Z',
      });
    });
  });

  // ===========================================================================
  // Fallback Summary Tests
  // ===========================================================================

  describe('createFallbackSummary', () => {
    const callCreateFallback = (service: AIService, phaseName: string, conversation: ChatMessage[]) => {
      return (service as any).createFallbackSummary(phaseName, conversation);
    };

    const mockConversation: ChatMessage[] = [
      { id: '1', sender: 'coach', content: 'What do you love?', timestamp: '' },
      { id: '2', sender: 'user', content: 'I love creating things and solving problems', timestamp: '' },
      { id: '3', sender: 'coach', content: 'Tell me more', timestamp: '' },
      { id: '4', sender: 'user', content: 'I also love helping people learn', timestamp: '' },
    ];

    it('should create fallback for phase1_love', () => {
      const result = callCreateFallback(service, 'phase1_love', mockConversation);

      expect(result.love).toBeDefined();
      expect(result.love.bullets).toHaveLength(2);
      expect(result.key_insights).toEqual([]);
    });

    it('should create fallback for phase2_good_at', () => {
      const result = callCreateFallback(service, 'phase2_good_at', mockConversation);

      expect(result.good_at).toBeDefined();
      expect(result.good_at.bullets).toHaveLength(2);
    });

    it('should create fallback for phase3_world', () => {
      const result = callCreateFallback(service, 'phase3_world', mockConversation);

      expect(result.world_needs).toBeDefined();
      expect(result.world_needs.who_to_help).toEqual([]);
    });

    it('should create fallback for phase4_paid', () => {
      const result = callCreateFallback(service, 'phase4_paid', mockConversation);

      expect(result.paid_for).toBeDefined();
      expect(result.paid_for.current).toBeDefined();
      expect(result.paid_for.potential).toBeDefined();
    });

    it('should truncate long messages to 150 chars', () => {
      const longMessage = 'x'.repeat(200);
      const conversation: ChatMessage[] = [
        { id: '1', sender: 'user', content: longMessage, timestamp: '' },
      ];

      const result = callCreateFallback(service, 'phase1_love', conversation);

      expect(result.love.bullets[0].length).toBe(150);
    });
  });

  // ===========================================================================
  // fetchModels Tests
  // ===========================================================================

  describe('fetchModels', () => {
    it('should return empty array when API not available', async () => {
      const serviceWithoutApi = new AIService({} as Services);
      const models = await serviceWithoutApi.fetchModels();
      expect(models).toEqual([]);
    });

    it('should parse models from API response with models array', async () => {
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        models: [
          { name: 'llama3', provider: 'ollama', server_name: 'Local', server_id: 'local-1' },
          { name: 'gpt-4', provider: 'openai', server_name: 'OpenAI', server_id: 'openai-1' },
        ],
      });

      const models = await service.fetchModels();

      expect(models).toHaveLength(2);
      expect(models[0]).toEqual({
        name: 'llama3',
        provider: 'ollama',
        providerId: 'ollama_servers_settings',
        serverName: 'Local',
        serverId: 'local-1',
      });
      expect(models[1].provider).toBe('openai');
    });

    it('should handle data.models nested structure', async () => {
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        data: {
          models: [{ name: 'claude-3', provider: 'anthropic' }],
        },
      });

      const models = await service.fetchModels();

      expect(models).toHaveLength(1);
      expect(models[0].provider).toBe('anthropic');
    });

    it('should handle array response directly', async () => {
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce([
        { name: 'mistral', provider: 'openrouter' },
      ]);

      const models = await service.fetchModels();

      expect(models).toHaveLength(1);
      expect(models[0].name).toBe('mistral');
    });

    it('should default to ollama provider when not specified', async () => {
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        models: [{ name: 'local-model' }],
      });

      const models = await service.fetchModels();

      expect(models[0].provider).toBe('ollama');
      expect(models[0].providerId).toBe('ollama_servers_settings');
    });

    it('should use id if name not available', async () => {
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        models: [{ id: 'model-via-id' }],
      });

      const models = await service.fetchModels();

      expect(models[0].name).toBe('model-via-id');
    });

    it('should return empty array for non-array response', async () => {
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        models: 'not-an-array',
      });

      const models = await service.fetchModels();

      expect(models).toEqual([]);
    });
  });

  // ===========================================================================
  // Temp State Management Tests
  // ===========================================================================

  describe('saveTempState', () => {
    it('should save temp state to localStorage', async () => {
      const state = { sessionMode: 'why_finder', messages: [] };

      await service.saveTempState(state);

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'braindrive_whydetector_temp_state',
        expect.stringContaining('"sessionMode":"why_finder"')
      );
    });

    it('should add lastUpdated timestamp', async () => {
      const state = { data: 'test' };

      await service.saveTempState(state);

      const savedData = JSON.parse(localStorageMock.setItem.mock.calls[0][1]);
      expect(savedData.lastUpdated).toBeDefined();
      expect(new Date(savedData.lastUpdated).getTime()).toBeLessThanOrEqual(Date.now());
    });

    it('should not throw on save error', async () => {
      localStorageMock.setItem.mockImplementationOnce(() => {
        throw new Error('Storage full');
      });

      // Should not throw
      await expect(service.saveTempState({ data: 'test' })).resolves.toBeUndefined();
    });
  });

  describe('loadTempState', () => {
    it('should load temp state from localStorage', async () => {
      const state = { sessionMode: 'ikigai_builder', messages: ['hello'] };
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(state));

      const result = await service.loadTempState();

      expect(result).toEqual(state);
    });

    it('should return null when no temp state exists', async () => {
      localStorageMock.getItem.mockReturnValueOnce(null);

      const result = await service.loadTempState();

      expect(result).toBeNull();
    });

    it('should return null on parse error', async () => {
      localStorageMock.getItem.mockReturnValueOnce('invalid{json');

      const result = await service.loadTempState();

      expect(result).toBeNull();
    });
  });

  // ===========================================================================
  // Why Profile Storage Tests
  // ===========================================================================

  describe('loadWhyProfiles', () => {
    it('should load profiles from API when available', async () => {
      const profiles = [{ id: 'p1', name: 'Profile 1' }];
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        success: true,
        profiles,
      });

      const result = await service.loadWhyProfiles();

      expect(result).toEqual(profiles);
      expect(mockServices.api.get).toHaveBeenCalledWith('/api/v1/ikigai/why-profiles/files');
    });

    it('should fallback to localStorage when API fails', async () => {
      (mockServices.api.get as jest.Mock).mockRejectedValueOnce(new Error('Network error'));
      const localProfiles = [{ id: 'local1', name: 'Local Profile' }];
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(localProfiles));

      const result = await service.loadWhyProfiles();

      expect(result).toEqual(localProfiles);
    });

    it('should return empty array when both API and localStorage fail', async () => {
      (mockServices.api.get as jest.Mock).mockRejectedValueOnce(new Error('API error'));
      localStorageMock.getItem.mockReturnValueOnce(null);

      const result = await service.loadWhyProfiles();

      expect(result).toEqual([]);
    });
  });

  describe('saveWhyProfile', () => {
    const mockProfile: WhyProfile = {
      id: 'why_test',
      name: 'Test Profile',
      createdAt: '2026-01-26T12:00:00Z',
      summary: 'Test summary',
      patterns: 'Test patterns',
      whyStatement: 'To test so that tests pass',
      whyExplanation: 'Explanation',
      whatYouLove: ['testing'],
      whatYouAreGoodAt: ['writing tests'],
      modelUsed: 'test-model',
      exchangeCount: 12,
    };

    it('should save profile via API when available', async () => {
      (mockServices.api.post as jest.Mock).mockResolvedValueOnce({
        success: true,
        filename: 'why_test.json',
      });

      const result = await service.saveWhyProfile(mockProfile);

      expect(result).toEqual(mockProfile);
      expect(mockServices.api.post).toHaveBeenCalledWith(
        '/api/v1/ikigai/why-profiles/file',
        mockProfile
      );
    });

    it('should fallback to localStorage when API fails', async () => {
      (mockServices.api.post as jest.Mock).mockRejectedValueOnce(new Error('API error'));
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify([]));

      const result = await service.saveWhyProfile(mockProfile);

      expect(result).toEqual(mockProfile);
      expect(localStorageMock.setItem).toHaveBeenCalled();
    });

    it('should update existing profile in localStorage', async () => {
      (mockServices.api.post as jest.Mock).mockRejectedValueOnce(new Error('API error'));
      const existingProfiles = [{ ...mockProfile, name: 'Old Name' }];
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(existingProfiles));

      await service.saveWhyProfile(mockProfile);

      const savedData = JSON.parse(localStorageMock.setItem.mock.calls[0][1]);
      expect(savedData).toHaveLength(1);
      expect(savedData[0].name).toBe('Test Profile');
      expect(savedData[0].updatedAt).toBeDefined();
    });
  });

  describe('getWhyProfile', () => {
    it('should return profile by ID', async () => {
      const profiles = [
        { id: 'p1', name: 'Profile 1' },
        { id: 'p2', name: 'Profile 2' },
      ];
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        success: true,
        profiles,
      });

      const result = await service.getWhyProfile('p2');

      expect(result).toEqual({ id: 'p2', name: 'Profile 2' });
    });

    it('should return null when profile not found', async () => {
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        success: true,
        profiles: [],
      });

      const result = await service.getWhyProfile('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('deleteWhyProfile', () => {
    it('should delete profile from localStorage', async () => {
      const profiles = [
        { id: 'keep', name: 'Keep' },
        { id: 'delete', name: 'Delete' },
      ];
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(profiles));

      await service.deleteWhyProfile('delete');

      const savedData = JSON.parse(localStorageMock.setItem.mock.calls[0][1]);
      expect(savedData).toHaveLength(1);
      expect(savedData[0].id).toBe('keep');
    });

    it('should handle missing profiles gracefully', async () => {
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify([]));

      // Should not throw even when profile doesn't exist
      await expect(service.deleteWhyProfile('nonexistent')).resolves.toBeUndefined();
    });
  });

  // ===========================================================================
  // Ikigai Profile Storage Tests
  // ===========================================================================

  describe('loadIkigaiProfiles', () => {
    it('should load profiles from API when available', async () => {
      const profiles = [{ id: 'ik1', name: 'Ikigai 1' }];
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        success: true,
        profiles,
      });

      const result = await service.loadIkigaiProfiles();

      expect(result).toEqual(profiles);
      expect(mockServices.api.get).toHaveBeenCalledWith('/api/v1/ikigai/ikigai-profiles/files');
    });

    it('should fallback to localStorage when API fails', async () => {
      (mockServices.api.get as jest.Mock).mockRejectedValueOnce(new Error('Network error'));
      const localProfiles = [{ id: 'local_ik', name: 'Local Ikigai' }];
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(localProfiles));

      const result = await service.loadIkigaiProfiles();

      expect(result).toEqual(localProfiles);
    });
  });

  describe('saveIkigaiProfile', () => {
    const mockIkigaiProfile: IkigaiProfile = {
      id: 'ik_test',
      name: 'Test Ikigai',
      createdAt: '2026-01-26T12:00:00Z',
      whyStatement: 'To create so that others benefit',
      love: { bullets: [], summary: '' },
      goodAt: { bullets: [], summary: '' },
      worldNeeds: { bullets: [], summary: '' },
      paidFor: { bullets: [], summary: '' },
      overlaps: {
        mission: { bullets: [], summary: '' },
        profession: { bullets: [], summary: '' },
        vocation: { bullets: [], summary: '' },
        passion: { bullets: [], summary: '' },
      },
      keyPatterns: [],
      autoFilledPhases: { phase1_love: false, phase2_good_at: false },
      isComplete: false,
    };

    it('should save profile via API when available', async () => {
      (mockServices.api.post as jest.Mock).mockResolvedValueOnce({
        success: true,
        filename: 'ik_test.json',
      });

      const result = await service.saveIkigaiProfile(mockIkigaiProfile);

      expect(result).toEqual(mockIkigaiProfile);
      expect(mockServices.api.post).toHaveBeenCalledWith(
        '/api/v1/ikigai/ikigai-profiles/file',
        mockIkigaiProfile
      );
    });

    it('should fallback to localStorage when API fails', async () => {
      (mockServices.api.post as jest.Mock).mockRejectedValueOnce(new Error('API error'));
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify([]));

      const result = await service.saveIkigaiProfile(mockIkigaiProfile);

      expect(result).toEqual(mockIkigaiProfile);
      expect(localStorageMock.setItem).toHaveBeenCalled();
    });
  });

  describe('deleteIkigaiProfile', () => {
    it('should delete profile from localStorage', async () => {
      const profiles = [
        { id: 'keep_ik', name: 'Keep Ikigai' },
        { id: 'delete_ik', name: 'Delete Ikigai' },
      ];
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(profiles));

      await service.deleteIkigaiProfile('delete_ik');

      const savedData = JSON.parse(localStorageMock.setItem.mock.calls[0][1]);
      expect(savedData).toHaveLength(1);
      expect(savedData[0].id).toBe('keep_ik');
    });
  });

  describe('getIkigaiProfile', () => {
    it('should return profile by ID', async () => {
      const profiles = [
        { id: 'ik1', name: 'Ikigai 1' },
        { id: 'ik2', name: 'Ikigai 2' },
      ];
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        success: true,
        profiles,
      });

      const result = await service.getIkigaiProfile('ik1');

      expect(result).toEqual({ id: 'ik1', name: 'Ikigai 1' });
    });

    it('should return null when profile not found', async () => {
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        success: true,
        profiles: [],
      });

      const result = await service.getIkigaiProfile('nonexistent');

      expect(result).toBeNull();
    });
  });

  // ===========================================================================
  // buildShortSummaryForModel Tests
  // ===========================================================================

  describe('buildShortSummaryForModel', () => {
    it('should include why statement when provided', () => {
      const phaseStorage = {
        phase1: null,
        phase2: null,
        phase3: null,
        phase4: null,
      };
      const whyProfile: WhyProfile = {
        id: 'w1',
        name: 'Test',
        createdAt: '',
        summary: '',
        patterns: '',
        whyStatement: 'To inspire so that people grow',
        whyExplanation: '',
        whatYouLove: [],
        whatYouAreGoodAt: [],
        modelUsed: '',
        exchangeCount: 12,
      };

      const result = service.buildShortSummaryForModel(phaseStorage, whyProfile);

      expect(result).toContain('WHY: "To inspire so that people grow"');
    });

    it('should include phase 1 bullets when available', () => {
      const phaseStorage = {
        phase1: {
          love: { bullets: ['creativity', 'music', 'art', 'dance', 'extra'], summary: '', quotes: [] },
          key_insights: [],
        },
        phase2: null,
        phase3: null,
        phase4: null,
      };

      const result = service.buildShortSummaryForModel(phaseStorage, null);

      expect(result).toContain('PHASE 1 (What I Love)');
      expect(result).toContain('creativity');
      // Should only include first 4 items
      expect(result).not.toContain('extra');
    });

    it('should use whyProfile love data when phase1 not available', () => {
      const phaseStorage = {
        phase1: null,
        phase2: null,
        phase3: null,
        phase4: null,
      };
      const whyProfile: WhyProfile = {
        id: 'w1',
        name: 'Test',
        createdAt: '',
        summary: '',
        patterns: '',
        whyStatement: '',
        whyExplanation: '',
        whatYouLove: ['teaching', 'learning'],
        whatYouAreGoodAt: [],
        modelUsed: '',
        exchangeCount: 12,
      };

      const result = service.buildShortSummaryForModel(phaseStorage, whyProfile);

      expect(result).toContain('FROM WHY PROFILE (Love)');
      expect(result).toContain('teaching');
    });

    it('should include phase 2 and 3 data when available', () => {
      const phaseStorage = {
        phase1: null,
        phase2: {
          goodAt: { bullets: ['programming', 'writing'], summary: '', quotes: [] },
          key_insights: [],
        },
        phase3: {
          worldNeeds: { bullets: ['education', 'health'], summary: '', quotes: [], who_to_help: [] },
          key_insights: [],
        },
        phase4: null,
      };

      const result = service.buildShortSummaryForModel(phaseStorage, null);

      expect(result).toContain('PHASE 2 (What I\'m Good At)');
      expect(result).toContain('programming');
      expect(result).toContain('PHASE 3 (World Needs)');
      expect(result).toContain('education');
    });

    it('should use whyProfile goodAt when phase2 not available', () => {
      const phaseStorage = {
        phase1: null,
        phase2: null,
        phase3: null,
        phase4: null,
      };
      const whyProfile: WhyProfile = {
        id: 'w1',
        name: 'Test',
        createdAt: '',
        summary: '',
        patterns: '',
        whyStatement: '',
        whyExplanation: '',
        whatYouLove: [],
        whatYouAreGoodAt: ['communication', 'analysis'],
        modelUsed: '',
        exchangeCount: 12,
      };

      const result = service.buildShortSummaryForModel(phaseStorage, whyProfile);

      expect(result).toContain('FROM WHY PROFILE (Good At)');
      expect(result).toContain('communication');
    });

    it('should return empty string when no data available', () => {
      const phaseStorage = {
        phase1: null,
        phase2: null,
        phase3: null,
        phase4: null,
      };

      const result = service.buildShortSummaryForModel(phaseStorage, null);

      expect(result).toBe('');
    });
  });

  // ===========================================================================
  // Additional Edge Case Tests
  // ===========================================================================

  describe('clearTempState', () => {
    it('should remove temp state from localStorage', async () => {
      await service.clearTempState();

      expect(localStorageMock.removeItem).toHaveBeenCalledWith(
        'braindrive_whydetector_temp_state'
      );
    });
  });

  // ===========================================================================
  // createIkigaiProfile Tests
  // ===========================================================================

  describe('fetchIkigaiProfiles', () => {
    it('should return summaries of all profiles', async () => {
      const profiles = [
        { id: 'ik1', name: 'Ikigai 1', whyStatement: 'To create', isComplete: true, createdAt: '2026-01-26' },
      ];
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        success: true,
        profiles,
      });

      const result = await service.fetchIkigaiProfiles();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('ik1');
      expect(result[0].name).toBe('Ikigai 1');
    });
  });

  describe('fetchIkigaiProfile', () => {
    it('should return a single profile by ID', async () => {
      const profiles = [{ id: 'ik1', name: 'Test Profile' }];
      (mockServices.api.get as jest.Mock).mockResolvedValueOnce({
        success: true,
        profiles,
      });

      const result = await service.fetchIkigaiProfile('ik1');

      expect(result).toEqual({ id: 'ik1', name: 'Test Profile' });
    });
  });

  describe('createIkigaiProfile', () => {
    it('should create and save a new Ikigai profile', async () => {
      (mockServices.api.post as jest.Mock).mockResolvedValueOnce({
        success: true,
        filename: 'test.json',
      });

      const profileData = {
        name: 'New Ikigai',
        whyStatement: 'To create so that others benefit',
        love: { bullets: ['creativity'], summary: 'Loves creating' },
        goodAt: { bullets: ['coding'], summary: 'Good at coding' },
        worldNeeds: { bullets: ['innovation'], summary: 'World needs innovation' },
        paidFor: { bullets: ['software'], summary: 'Gets paid for software' },
        overlaps: {
          mission: { bullets: [], summary: '' },
          profession: { bullets: [], summary: '' },
          vocation: { bullets: [], summary: '' },
          passion: { bullets: [], summary: '' },
        },
      };

      const result = await service.createIkigaiProfile(profileData);

      expect(result).toBeDefined();
      expect(result?.name).toBe('New Ikigai');
      expect(result?.id).toMatch(/^ikigai_/);
      expect(result?.isComplete).toBe(true);
      expect(result?.createdAt).toBeDefined();
    });

    it('should use optional fields with defaults', async () => {
      (mockServices.api.post as jest.Mock).mockResolvedValueOnce({
        success: true,
        filename: 'test.json',
      });

      const profileData = {
        name: 'Minimal Ikigai',
        sourceWhyProfileId: 'why_123',
        love: { bullets: [], summary: '' },
        goodAt: { bullets: [], summary: '' },
        worldNeeds: { bullets: [], summary: '' },
        paidFor: { bullets: [], summary: '' },
        overlaps: {
          mission: { bullets: [], summary: '' },
          profession: { bullets: [], summary: '' },
          vocation: { bullets: [], summary: '' },
          passion: { bullets: [], summary: '' },
        },
      };

      const result = await service.createIkigaiProfile(profileData);

      expect(result?.sourceWhyProfileId).toBe('why_123');
      expect(result?.whyStatement).toBe('');
      expect(result?.keyPatterns).toEqual([]);
      expect(result?.autoFilledPhases).toEqual({ phase1_love: false, phase2_good_at: false });
    });
  });
});
