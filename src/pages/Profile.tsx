import React, { useEffect, useRef, useState } from "react";
import { useFinanceStore } from "../store/useFinanceStore";
import { Camera, User, Mail, Save, Shield, CheckCircle2 } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "../lib/utils";

const Profile: React.FC = () => {
  const user = useFinanceStore((s) => s.user);
  const accessToken = useFinanceStore((s) => s.accessToken);
  const updateUserProfile = useFinanceStore((s) => s.updateUserProfile);
  const uploadProfilePhoto = useFinanceStore((s) => s.uploadProfilePhoto);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setEmail(user.email);
    setPhotoUrl(user.photoUrl ?? "");
  }, [user]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void (async () => {
      setError(null);
      setSaving(true);
      try {
        await updateUserProfile({
          name: name.trim(),
        });
        setIsSuccess(true);
        setTimeout(() => setIsSuccess(false), 3000);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setSaving(false);
      }
    })();
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file || !accessToken) return;
    void (async () => {
      setError(null);
      setUploadingPhoto(true);
      try {
        await uploadProfilePhoto(file);
        setPhotoUrl(useFinanceStore.getState().user?.photoUrl ?? "");
        setIsSuccess(true);
        setTimeout(() => setIsSuccess(false), 3000);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setUploadingPhoto(false);
      }
    })();
  };

  return (
    <motion.div className="w-full space-y-8">
      <header>
        <h1 className="text-3xl font-bold text-slate-800">Mi Perfil</h1>
        <p className="text-slate-500">Gestiona tus datos personales y apariencia.</p>
      </header>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
        <div className="space-y-6 md:col-span-1">
          <div className="flex flex-col items-center rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="group relative">
              <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-3xl border-4 border-white bg-indigo-50 shadow-xl">
                {photoUrl ? (
                  <img src={photoUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <User size={48} className="text-indigo-200" />
                )}
              </div>
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileRef.current?.click()}
                className={cn(
                  "absolute -bottom-2 -right-2 flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-white bg-indigo-600 text-white shadow-lg transition-transform hover:scale-105",
                  uploadingPhoto && "cursor-wait opacity-70",
                )}
                title="Subir foto de perfil"
              >
                <Camera size={18} />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handlePhotoChange}
              />
            </div>
            <div className="mt-6">
              <h3 className="text-xl font-bold text-slate-800">{user?.name ?? "—"}</h3>
              <p className="text-sm text-slate-400">{user?.email}</p>
              <p className="mt-2 text-xs font-medium text-slate-400">
                {uploadingPhoto ? "Subiendo foto…" : "JPG, PNG, WEBP o GIF · máx. 5 MB"}
              </p>
            </div>
          </div>

          <motion.div className="space-y-4 rounded-3xl bg-slate-900 p-6 text-white">
            <div className="flex items-center gap-3">
              <Shield size={20} className="text-indigo-400" />
              <span className="text-sm font-bold uppercase tracking-widest">Seguridad</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Tu sesión está protegida con JWT. El correo de acceso no se puede cambiar desde aquí; usa soporte si
              necesitas actualizarlo.
            </p>
          </motion.div>
        </div>

        <div className="md:col-span-2">
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-xl"
          >
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-4">
                <label className="block text-xs font-bold uppercase tracking-widest text-slate-400">
                  Nombre
                </label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    className="w-full rounded-2xl border-none bg-slate-50 py-4 pl-12 pr-4 font-medium outline-none focus:ring-2 focus:ring-indigo-500"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </div>

              <motion.div className="space-y-4">
                <label className="block text-xs font-bold uppercase tracking-widest text-slate-400">
                  Correo electrónico
                </label>
                <motion.div className="relative">
                  <Mail className="absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    readOnly
                    className="w-full cursor-not-allowed rounded-2xl border-none bg-slate-100 py-4 pl-12 pr-4 font-medium text-slate-600 outline-none"
                    value={email}
                  />
                </motion.div>
                <p className="text-xs text-slate-400">Solo lectura. Es el usuario con el que inicias sesión.</p>
              </motion.div>

              <div className="flex flex-wrap items-center gap-4 pt-6">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-2xl bg-indigo-600 px-10 py-4 font-bold text-white shadow-lg shadow-indigo-100 transition-all hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Save size={18} />
                  {saving ? "Guardando…" : "Guardar cambios"}
                </button>
                {isSuccess && (
                  <span className="flex animate-pulse items-center gap-1 text-sm font-bold text-emerald-600">
                    <CheckCircle2 size={16} /> Perfil actualizado
                  </span>
                )}
              </div>
            </form>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
};

export default Profile;
