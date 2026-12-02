import React, { useState, useEffect, useCallback } from 'react';
import {
  UserPlus,
  Trash2,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Shield,
  Link2,
  Copy,
  Check,
} from 'lucide-react';
import { AuthUser, UserRole } from '../types/lpj';

interface UsersAdminViewProps {
  token: string;
  currentUser: AuthUser;
}

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Admin Sistem',
  BENDAHARA: 'Bendahara Pengeluaran',
  KEPALA_SEKOLAH: 'Kepala Sekolah',
  KETUA: 'Ketua Pelaksana / PPK',
};

export const UsersAdminView: React.FC<UsersAdminViewProps> = ({ token, currentUser }) => {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // New user form
  const [username, setUsername] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [nip, setNip] = useState('');
  const [role, setRole] = useState<UserRole>('BENDAHARA');
  const [password, setPassword] = useState('');

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const officialUrl = window.location.origin;

  const notifySuccess = (msg: string) => {
    setSuccessMsg(msg);
    setErrorMsg('');
    setTimeout(() => setSuccessMsg(''), 3500);
  };

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal memuat daftar pengguna.');
        return;
      }
      setUsers(data.users || []);
    } catch {
      setErrorMsg('Gagal menghubungi server.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleCopyOfficialUrl = async () => {
    try {
      await navigator.clipboard.writeText(officialUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setErrorMsg('Gagal menyalin link. Anda dapat menyalinnya langsung dari kotak link.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          namaLengkap: namaLengkap.trim(),
          nip: nip.trim() || '-',
          role,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal menambahkan akun.');
        return;
      }
      setUsername('');
      setNamaLengkap('');
      setNip('');
      setPassword('');
      notifySuccess(`Akun ${ROLE_LABELS[role]} (${data.user.username}) berhasil didaftarkan.`);
      await fetchUsers();
    } catch {
      setErrorMsg('Gagal menyimpan akun baru.');
    }
  };

  const handleToggleActive = async (u: AuthUser) => {
    setErrorMsg('');
    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal memperbarui status akun.');
        return;
      }
      notifySuccess(`Status akun ${u.username} diperbarui.`);
      await fetchUsers();
    } catch {
      setErrorMsg('Gagal menghubungi server.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setErrorMsg('');
    try {
      const res = await fetch(`/api/users/${resetTarget.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal mengatur ulang kata sandi.');
        return;
      }
      setResetTarget(null);
      setNewPassword('');
      notifySuccess(`Kata sandi akun ${resetTarget.username} berhasil diubah.`);
    } catch {
      setErrorMsg('Gagal menghubungi server.');
    }
  };

  const handleDeleteUser = async (u: AuthUser) => {
    setErrorMsg('');
    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal menghapus akun.');
        return;
      }
      notifySuccess(`Akun ${u.username} berhasil dihapus dari sistem.`);
      await fetchUsers();
    } catch {
      setErrorMsg('Gagal menghubungi server.');
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Official SMKN Kiarapedes Link Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-start gap-2.5 border-b border-slate-200 pb-3">
          <Link2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Link Resmi Portal SIM-LPJ SMK Negeri Kiarapedes
            </h2>
            <p className="text-xs text-slate-500">
              Link ini dipatenkan khusus untuk SMK Negeri Kiarapedes. Hanya akun aktif yang terdaftar pada tabel di bawah ini yang dapat masuk dan mengubah data sesuai hak akses masing-masing.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="text"
            readOnly
            value={officialUrl}
            onClick={(e) => (e.target as HTMLInputElement).select()}
            className="flex-1 px-3 py-2 text-xs font-mono-num bg-slate-50 border border-slate-300 rounded-lg text-slate-700"
          />
          <button
            type="button"
            onClick={handleCopyOfficialUrl}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Link Disalin' : 'Salin Link Resmi'}</span>
          </button>
        </div>
      </div>

      {/* Create New User Form */}
      <form
        onSubmit={handleCreateUser}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <Shield className="w-4 h-4 text-teal-700" />
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Daftarkan Akun Pejabat / Pengelola LPJ SMKN Kiarapedes
            </h2>
            <p className="text-xs text-slate-500">
              Buat akses login resmi untuk Bendahara, Kepala Sekolah, Ketua Pelaksana / PPK, atau Admin tambahan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Peran / Jabatan</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="BENDAHARA">Bendahara</option>
              <option value="KEPALA_SEKOLAH">Kepala Sekolah</option>
              <option value="KETUA">Ketua / PPK</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Username Login</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              placeholder="Contoh: bendahara"
              className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap & Gelar</label>
            <input
              type="text"
              value={namaLengkap}
              onChange={(e) => setNamaLengkap(e.target.value)}
              required
              placeholder="Contoh: Rina Marlina, S.E."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">NIP (Opsional)</label>
            <input
              type="text"
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              placeholder="19840718 ..."
              className="w-full px-3 py-2 font-mono-num border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Kata Sandi</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="Min. 6 karakter"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>Daftarkan Akun Pengguna</span>
          </button>
        </div>
      </form>

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-display font-bold text-slate-900">
            Daftar Akun Terdaftar ({users.length})
          </h3>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Memuat daftar akun...</div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada akun tersimpan di database server.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Username</th>
                  <th className="px-4 py-2.5 font-semibold">Nama Lengkap & NIP</th>
                  <th className="px-4 py-2.5 font-semibold">Peran / Jabatan</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono-num font-semibold text-slate-900">
                        {u.username}
                        {isSelf && (
                          <span className="ml-2 text-[10px] font-sans text-teal-700 font-semibold">
                            (Sesi Anda)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{u.namaLengkap}</div>
                        <div className="text-[11px] font-mono-num text-slate-500">
                          NIP. {u.nip || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {ROLE_LABELS[u.role]}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleToggleActive(u)}
                          className={`text-xs font-semibold ${
                            u.isActive ? 'text-emerald-700' : 'text-red-600'
                          } disabled:opacity-50`}
                        >
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(u);
                              setNewPassword('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Reset Sandi</span>
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
                              title="Hapus akun"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleResetPassword}
            className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-display font-bold text-slate-900">
                Atur Ulang Kata Sandi: {resetTarget.username}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{resetTarget.namaLengkap}</p>
            </div>
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">
                Kata Sandi Baru (Min. 6 karakter)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={6}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                Simpan Sandi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
