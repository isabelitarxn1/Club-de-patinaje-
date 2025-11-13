
import React, { useState, useMemo } from 'react';

interface StudentFormProps {
  onAddStudent: (name: string, photoUrl: string, phone: string, dob: string, idDocument: string, guardian: string, guardianPhone: string) => void;
  onClose: () => void;
}

export const StudentForm: React.FC<StudentFormProps> = ({ onAddStudent, onClose }) => {
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [guardian, setGuardian] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [idDocument, setIdDocument] = useState('');

  const calculateAge = (birthDate: string): number | null => {
    if (!birthDate) return null;
    try {
        const today = new Date();
        const birth = new Date(birthDate);
        let age = today.getFullYear() - birth.getFullYear();
        const monthDifference = today.getMonth() - birth.getMonth();
        if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birth.getDate())) {
            age--;
        }
        return age;
    } catch(e) {
        return null;
    }
  };

  const age = useMemo(() => calculateAge(dob), [dob]);
  const isMinor = age !== null && age < 18;

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setPhoto(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onAddStudent(name.trim(), photoPreview || `https://picsum.photos/seed/${name.trim()}/200`, phone, dob, idDocument, guardian, guardianPhone);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-lg shadow-xl w-full max-w-md">
        <form onSubmit={handleSubmit} className="p-6 max-h-[90vh] overflow-y-auto">
          <h2 className="text-2xl font-bold text-white mb-6">Inscribir Nuevo Alumno</h2>
          
          <div className="space-y-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-300 mb-2">Nombre Completo</label>
              <input type="text" id="name" value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-gray-700 border border-gray-600 text-white rounded-md p-2 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500" required />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="idDocument" className="block text-sm font-medium text-gray-300 mb-2">Documento de Identidad</label>
                <input type="text" id="idDocument" value={idDocument} onChange={(e) => setIdDocument(e.target.value)} className="w-full bg-gray-700 border border-gray-600 text-white rounded-md p-2 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500" required />
              </div>
              <div>
                <label htmlFor="dob" className="block text-sm font-medium text-gray-300 mb-2">Fecha de Nacimiento</label>
                <input type="date" id="dob" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full bg-gray-700 border border-gray-600 text-white rounded-md p-2 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500" required />
                 {age !== null && <p className="text-xs text-gray-400 mt-1">Edad: {age} años</p>}
              </div>
            </div>

             <div>
                <label htmlFor="phone" className="block text-sm font-medium text-gray-300 mb-2">Número de Celular</label>
                <input type="tel" id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full bg-gray-700 border border-gray-600 text-white rounded-md p-2 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500" required />
              </div>

            {isMinor && (
              <div className="space-y-4 border-t border-gray-700 pt-4 mt-4">
                <p className="text-sm text-yellow-300">El alumno es menor de edad. Se requiere información del responsable.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="guardian" className="block text-sm font-medium text-gray-300 mb-2">Nombre del Responsable</label>
                        <input type="text" id="guardian" value={guardian} onChange={(e) => setGuardian(e.target.value)} className="w-full bg-gray-700 border border-gray-600 text-white rounded-md p-2 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500" required={isMinor} />
                    </div>
                    <div>
                        <label htmlFor="guardianPhone" className="block text-sm font-medium text-gray-300 mb-2">Celular del Responsable</label>
                        <input type="tel" id="guardianPhone" value={guardianPhone} onChange={(e) => setGuardianPhone(e.target.value)} className="w-full bg-gray-700 border border-gray-600 text-white rounded-md p-2 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500" required={isMinor} />
                    </div>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="photo" className="block text-sm font-medium text-gray-300 mb-2">Foto de Perfil</label>
              <div className="mt-2 flex items-center space-x-4">
                <span className="h-16 w-16 rounded-full overflow-hidden bg-gray-700">
                  {photoPreview ? (
                    <img src={photoPreview} alt="Preview" className="h-full w-full object-cover" />
                  ) : (
                    <svg className="h-full w-full text-gray-500" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M24 20.993V24H0v-2.997A14.977 14.977 0 0112.004 15c4.904 0 9.26 2.354 11.996 5.993zM16.002 8.999a4 4 0 11-8 0 4 4 0 018 0z" />
                    </svg>
                  )}
                </span>
                <label htmlFor="photo-upload" className="cursor-pointer bg-gray-700 hover:bg-gray-600 text-white font-medium py-2 px-3 border border-gray-600 rounded-md shadow-sm text-sm">
                  <span>Subir foto</span>
                  <input id="photo-upload" name="photo-upload" type="file" className="sr-only" accept="image/*" onChange={handlePhotoChange} />
                </label>
              </div>
            </div>
          </div>

          <div className="mt-6 flex justify-end space-x-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md text-sm font-medium text-gray-300 bg-gray-600 hover:bg-gray-500"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-md text-sm font-medium text-white bg-cyan-600 hover:bg-cyan-700"
            >
              Inscribir Alumno
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};