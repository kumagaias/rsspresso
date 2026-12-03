import { authenticate } from './auth.js';
import { getItem, getUserProfile } from './dynamodb.js';

jest.mock('./dynamodb.js', () => ({
  getItem: jest.fn(), getUserProfile: jest.fn(), replaceUserApiKey: jest.fn(), putItem: jest.fn(),
}));

describe('API token authentication', () => {
  beforeEach(() => jest.resetAllMocks());

  it('accepts the mapping only while it matches the account current key', async () => {
    (getItem as jest.Mock).mockResolvedValue({ userId: 'user' });
    (getUserProfile as jest.Mock).mockImplementation(async () => ({
      apiKeyId: (getItem as jest.Mock).mock.calls[0][0].replace('APIKEY#', ''),
    }));
    await expect(authenticate('current-token')).resolves.toBe('user');
    expect(getItem).toHaveBeenCalledWith(expect.stringMatching(/^APIKEY#/), 'USER', true);
    expect(getUserProfile).toHaveBeenCalledWith('user', true);
    (getUserProfile as jest.Mock).mockResolvedValue({ apiKeyId: 'replacement' });
    await expect(authenticate('old-token')).resolves.toBeNull();
  });

  it('rejects a token without an indexed account mapping', async () => {
    (getItem as jest.Mock).mockResolvedValue(undefined);
    await expect(authenticate('legacy-or-invalid-token')).resolves.toBeNull();
    expect(getUserProfile).not.toHaveBeenCalled();
  });

  it('rejects legacy email identities once Cognito is enabled', async () => {
    process.env.COGNITO_BROKER_ENABLED = 'true';
    (getItem as jest.Mock).mockResolvedValue({ userId: `email-${'a'.repeat(64)}` });
    await expect(authenticate('legacy-token')).resolves.toBeNull();
    expect(getUserProfile).not.toHaveBeenCalled();
    delete process.env.COGNITO_BROKER_ENABLED;
  });
});
