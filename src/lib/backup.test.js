import { describe, it, expect } from 'vitest';
import { buildBackup, encryptBackup, readBackup, sanitize, summarize, BackupError } from './backup.js';

const state = {
  onboarded: true, role: 'self', plan: 'premium', billing: { status: 'authorized' },
  periodDays: ['2026-10-06', '2026-10-07', '2026-11-03', '2026-11-04', '2026-11-05'],
  logs: { '2026-11-03': { flow: 'heavy', symptoms: ['Cólicos'], mood: 'sad', note: 'privada', sex: null, orgasm: false, weight: null, temp: 36.5, pill: true, partnerNote: '' } },
  settings: { cycleLength: 28, periodLength: 5, theme: 'dark', pin: '1234', reminders: { enabled: true } },
  sharing: { name: 'Ana', shares: { cycle: true }, moments: [], inviteCode: 'ABCD-EFGH', inbox: [], dayNotes: { '2026-12-03': { text: 'Pensando en vos', name: 'Leo', at: 'x' } } },
  partner: { myName: '', prefs: {}, dayNotes: {} },
  cloud: { token: 'SECRETO', key: 'CLAVE-DEL-VINCULO', pairId: 'p1' },
  quiz: { days: { r0: { mine: [0, 1, 2, 3, 0] } } },
  profile: { photo: null },
};

describe('copia de seguridad', () => {
  it('incluye tus datos y NO las credenciales, la clave del vínculo, el PIN ni el plan', () => {
    const b = buildBackup(state, new Date('2026-11-29T12:00:00Z'));
    const text = JSON.stringify(b);
    expect(b).toMatchObject({ format: 'my-days-backup', version: 1, exportedAt: '2026-11-29T12:00:00.000Z' });
    expect(b.data.periodDays).toHaveLength(5);
    expect(b.data.logs['2026-11-03'].flow).toBe('heavy');
    expect(b.data.sharing.dayNotes['2026-12-03'].text).toBe('Pensando en vos');
    for (const secret of ['SECRETO', 'CLAVE-DEL-VINCULO', '1234', 'ABCD-EFGH', 'premium', 'authorized']) expect(text).not.toContain(secret);
  });

  it('ida y vuelta sin contraseña', async () => {
    const r = await readBackup(JSON.stringify(buildBackup(state)));
    expect(r.encrypted).toBe(false);
    expect(r.data.logs['2026-11-03']).toMatchObject({ flow: 'heavy', temp: 36.5, pill: true });
    expect(summarize(r.data)).toEqual({ periods: 2, loggedDays: 1, from: '2026-10-06', to: '2026-11-05' });
  });

  it('con contraseña: el archivo no se puede leer sin ella, y con la correcta vuelve igual', async () => {
    const file = JSON.stringify(await encryptBackup(buildBackup(state), 'mi clave larga', 1000));
    expect(file).not.toContain('Cólicos');
    expect(file).not.toContain('privada');
    await expect(readBackup(file)).rejects.toMatchObject({ code: 'NEEDS_PASSWORD' });
    await expect(readBackup(file, 'otra')).rejects.toMatchObject({ code: 'WRONG_PASSWORD' });
    const r = await readBackup(file, 'mi clave larga');
    expect(r.encrypted).toBe(true);
    expect(r.data.logs['2026-11-03'].symptoms).toEqual(['Cólicos']);
  });

  it('rechaza archivos que no son copias o son de una versión más nueva', async () => {
    await expect(readBackup('hola')).rejects.toBeInstanceOf(BackupError);
    await expect(readBackup('{"a":1}')).rejects.toMatchObject({ code: 'NOT_A_BACKUP' });
    await expect(readBackup('{"format":"my-days-backup","version":99,"data":{}}')).rejects.toMatchObject({ code: 'NEWER_VERSION' });
  });

  it('limpia un archivo editado a mano: solo fechas y valores conocidos', () => {
    const d = sanitize({
      periodDays: ['2026-11-03', 'mañana', 42, '2026-11-03'],
      logs: { '2026-11-03': { flow: 'mucho', mood: 'happy', temp: 99, weight: 60, hack: '<script>' }, 'no-es-fecha': { mood: 'happy' } },
      settings: { cycleLength: 500, theme: 'neon', periodLength: 5 },
      role: 'admin',
      profile: { photo: 'javascript:alert(1)' },
    });
    expect(d.periodDays).toEqual(['2026-11-03']);
    expect(Object.keys(d.logs)).toEqual(['2026-11-03']);
    expect(d.logs['2026-11-03']).toMatchObject({ flow: null, mood: 'happy', temp: null, weight: 60 });
    expect(d.logs['2026-11-03']).not.toHaveProperty('hack');
    expect(d.settings).toEqual({ periodLength: 5 });
    expect(d.role).toBe('self');
    expect(d.profile.photo).toBeNull();
  });
});
