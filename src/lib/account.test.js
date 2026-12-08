import { describe, it, expect, vi } from 'vitest';
import { deleteServerData, forgetPartnerDevice } from './account.js';
import { ApiError } from './api.js';

describe('deleteServerData', () => {
  it('sin token (nunca usó el servidor) no llama a nadie', async () => {
    const client = { deleteEverything: vi.fn() };
    await deleteServerData({ token: null }, client);
    expect(client.deleteEverything).not.toHaveBeenCalled();
  });

  it('borra con el token del teléfono', async () => {
    const client = { deleteEverything: vi.fn().mockResolvedValue(null) };
    await deleteServerData({ token: 'tok' }, client);
    expect(client.deleteEverything).toHaveBeenCalledWith('tok');
  });

  it('si el token ya no existe en el servidor, está todo borrado', async () => {
    const client = { deleteEverything: vi.fn().mockRejectedValue(new ApiError(401, 'HTTP_401')) };
    await expect(deleteServerData({ token: 'tok' }, client)).resolves.toBeUndefined();
  });

  it('sin conexión o si Mercado Pago falla, avisa (y no se borra el teléfono)', async () => {
    for (const err of [new ApiError(0, 'NETWORK'), new ApiError(502, 'PAYMENT_PROVIDER_ERROR')]) {
      const client = { deleteEverything: vi.fn().mockRejectedValue(err) };
      await expect(deleteServerData({ token: 'tok' }, client)).rejects.toBe(err);
    }
  });
});

describe('forgetPartnerDevice (él deja de estar vinculado)', () => {
  it('borra su teléfono del servidor con su token', async () => {
    const client = { deleteEverything: vi.fn().mockResolvedValue(null) };
    await forgetPartnerDevice({ token: 'tok' }, client);
    expect(client.deleteEverything).toHaveBeenCalledWith('tok');
  });

  it('sin conexión no frena: la app vuelve al inicio igual', async () => {
    const client = { deleteEverything: vi.fn().mockRejectedValue(new ApiError(0, 'NETWORK')) };
    await expect(forgetPartnerDevice({ token: 'tok' }, client)).resolves.toBeUndefined();
  });

  it('sin token no llama a nadie', async () => {
    const client = { deleteEverything: vi.fn() };
    await forgetPartnerDevice({ token: null }, client);
    expect(client.deleteEverything).not.toHaveBeenCalled();
  });
});
