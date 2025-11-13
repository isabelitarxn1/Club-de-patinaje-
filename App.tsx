
import React, { useState, useMemo } from 'react';
import { Student, View, AttendanceRecord, Membership } from './types';
import useLocalStorage from './hooks/useLocalStorage';
import { HomeIcon, UsersIcon, CalendarIcon, CheckCircleIcon, PauseIcon, PlayIcon } from './components/icons';
import { StudentForm } from './components/StudentForm';
import { generateReminderMessage } from './services/geminiService';
import { SparklesIcon } from './components/icons';

const App: React.FC = () => {
    const [students, setStudents] = useLocalStorage<Student[]>('roller_bello_students', []);
    const [currentView, setCurrentView] = useState<View>(View.Dashboard);
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [reminder, setReminder] = useState({ studentName: '', message: '' });
    const [isGenerating, setIsGenerating] = useState(false);
    const [attendanceDate, setAttendanceDate] = useState<string | null>(null);
    const [freezeModalInfo, setFreezeModalInfo] = useState<{ studentId: string; action: 'freeze' | 'unfreeze' } | null>(null);

    const activeStudents = useMemo(() => {
        const todayStr = new Date().toISOString().split('T')[0];
        return students.filter(s => {
            const latestMembership = s.memberships.length > 0 ? s.memberships.reduce((latest, current) => new Date(current.endDate) > new Date(latest.endDate) ? current : latest) : null;
            return latestMembership && latestMembership.startDate <= todayStr && latestMembership.endDate >= todayStr && latestMembership.status !== 'frozen';
        });
    }, [students]);
    
    const navigateTo = (view: View, studentId: string | null = null) => {
        setCurrentView(view);
        setSelectedStudentId(studentId);
    };

    const handleAddStudent = (name: string, photoUrl: string, phone: string, dob: string, idDocument: string, guardian: string, guardianPhone: string) => {
        const today = new Date();
        const endDate = new Date(today);
        endDate.setMonth(today.getMonth() + 1);

        const newStudent: Student = {
            id: Date.now().toString(),
            name,
            photoUrl,
            enrollmentDate: today.toISOString().split('T')[0],
            phone,
            dob,
            guardian: guardian || undefined,
            guardianPhone: guardianPhone || undefined,
            idDocument,
            memberships: [{
                id: Date.now().toString(),
                startDate: today.toISOString().split('T')[0],
                endDate: endDate.toISOString().split('T')[0],
                status: 'active',
                freezeHistory: [],
            }],
            attendance: [],
        };
        setStudents(prev => [...prev, newStudent]);
    };

    const handleRenewMembership = (studentId: string) => {
        setStudents(prevStudents => prevStudents.map(student => {
            if (student.id === studentId) {
                const lastMembership = student.memberships.sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0];
                const newStartDate = new Date(lastMembership.endDate);
                newStartDate.setDate(newStartDate.getDate() + 1);

                const newEndDate = new Date(newStartDate);
                newEndDate.setMonth(newEndDate.getMonth() + 1);

                const newMembership: Membership = {
                    id: Date.now().toString(),
                    startDate: newStartDate.toISOString().split('T')[0],
                    endDate: newEndDate.toISOString().split('T')[0],
                    status: 'active',
                    freezeHistory: [],
                };
                return { ...student, memberships: [...student.memberships, newMembership] };
            }
            return student;
        }));
    };

    const handleFreezeMembership = (studentId: string, freezeDate: string) => {
        setStudents(prev => prev.map(s => {
            if (s.id === studentId) {
                const updatedMemberships = [...s.memberships];
                const latestMembershipIndex = updatedMemberships.reduce((latestIndex, current, currentIndex, arr) => 
                    new Date(current.endDate) > new Date(arr[latestIndex].endDate) ? currentIndex : latestIndex, 0);
                
                const latestMembership = { ...updatedMemberships[latestMembershipIndex] };
                latestMembership.status = 'frozen';
                latestMembership.freezeHistory = [...(latestMembership.freezeHistory || []), { freezeDate, unfreezeDate: undefined }];
                updatedMemberships[latestMembershipIndex] = latestMembership;

                return { ...s, memberships: updatedMemberships };
            }
            return s;
        }));
        setFreezeModalInfo(null);
    };

    const handleUnfreezeMembership = (studentId: string, unfreezeDate: string) => {
        setStudents(prev => prev.map(s => {
            if (s.id === studentId) {
                const updatedMemberships = [...s.memberships];
                const latestMembershipIndex = updatedMemberships.reduce((latestIndex, current, currentIndex, arr) => 
                    new Date(current.endDate) > new Date(arr[latestIndex].endDate) ? currentIndex : latestIndex, 0);
                
                const latestMembership = { ...updatedMemberships[latestMembershipIndex] };
                const lastFreeze = latestMembership.freezeHistory?.slice(-1)[0];

                if (lastFreeze && !lastFreeze.unfreezeDate) {
                    const freezeStartDate = new Date(lastFreeze.freezeDate);
                    const unfreezeDateObj = new Date(unfreezeDate);

                    if (unfreezeDateObj < freezeStartDate) {
                        alert("La fecha de reactivación no puede ser anterior a la fecha de congelación.");
                        return s;
                    }
                    
                    const diffTime = unfreezeDateObj.getTime() - freezeStartDate.getTime();
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                    const currentEndDate = new Date(latestMembership.endDate);
                    currentEndDate.setUTCDate(currentEndDate.getUTCDate() + diffDays);
                    const newEndDateStr = currentEndDate.toISOString().split('T')[0];

                    latestMembership.endDate = newEndDateStr;
                    latestMembership.status = 'active';
                    lastFreeze.unfreezeDate = unfreezeDate;
                }

                updatedMemberships[latestMembershipIndex] = latestMembership;
                return { ...s, memberships: updatedMemberships };
            }
            return s;
        }));
        setFreezeModalInfo(null);
    };

    const handleRecordAttendance = (attendanceData: { [studentId: string]: 'present' | 'absent' | 'makeup' }, date: string) => {
        setStudents(prevStudents => prevStudents.map(student => {
            const status = attendanceData[student.id];
            if (status) {
                const newAttendance: AttendanceRecord = { date, status };
                // Remove any existing record for the same date before adding the new one
                const filteredAttendance = student.attendance.filter(a => a.date !== date);
                return { ...student, attendance: [...filteredAttendance, newAttendance] };
            }
            return student;
        }));
        alert('Asistencia guardada!');
        setAttendanceDate(null); // Close modal
    };
    
    const handleGenerateReminder = async (studentName: string, expiryDate: string) => {
        setIsGenerating(true);
        setReminder({ studentName, message: 'Generando recordatorio...' });
        const message = await generateReminderMessage(studentName, expiryDate);
        setReminder({ studentName, message });
        setIsGenerating(false);
    };

    const renderView = () => {
        switch (currentView) {
            case View.Students:
                return <StudentList students={students} navigateTo={navigateTo} onAddStudentClick={() => setShowForm(true)} />;
            case View.Attendance:
                return <ScheduleCalendar onDayClick={(date) => setAttendanceDate(date)} />;
            case View.StudentDetail:
                const student = students.find(s => s.id === selectedStudentId);
                return student ? <StudentDetail student={student} onRenew={handleRenewMembership} navigateTo={navigateTo} onFreezeToggle={(action) => setFreezeModalInfo({studentId: student.id, action})} /> : <Dashboard students={students} navigateTo={navigateTo} onGenerateReminder={handleGenerateReminder} />;
            case View.Dashboard:
            default:
                return <Dashboard students={students} navigateTo={navigateTo} onGenerateReminder={handleGenerateReminder} />;
        }
    };
    
    return (
        <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col md:flex-row">
            {showForm && <StudentForm onAddStudent={handleAddStudent} onClose={() => setShowForm(false)} />}
            {attendanceDate && (
                <AttendanceModal 
                    date={attendanceDate}
                    students={activeStudents}
                    onSave={handleRecordAttendance}
                    onClose={() => setAttendanceDate(null)}
                />
            )}
            {freezeModalInfo && (
                <FreezeUnfreezeModal
                    action={freezeModalInfo.action}
                    onClose={() => setFreezeModalInfo(null)}
                    onConfirm={(date) => {
                        if (freezeModalInfo.action === 'freeze') {
                            handleFreezeMembership(freezeModalInfo.studentId, date);
                        } else {
                            handleUnfreezeMembership(freezeModalInfo.studentId, date);
                        }
                    }}
                />
            )}
            {reminder.message && (
                <ReminderModal
                    studentName={reminder.studentName}
                    message={reminder.message}
                    isGenerating={isGenerating}
                    onClose={() => setReminder({ studentName: '', message: '' })}
                />
            )}

            {/* Sidebar Navigation for Desktop */}
            <aside className="hidden md:flex md:flex-col md:w-64 bg-gray-800 p-4 space-y-4">
                <h1 className="text-2xl font-bold text-cyan-400 text-center">Roller bello</h1>
                <nav className="flex flex-col space-y-2">
                    <NavItem icon={<HomeIcon />} label="Dashboard" isActive={currentView === View.Dashboard} onClick={() => navigateTo(View.Dashboard)} />
                    <NavItem icon={<UsersIcon />} label="Alumnos" isActive={currentView === View.Students || currentView === View.StudentDetail} onClick={() => navigateTo(View.Students)} />
                    <NavItem icon={<CheckCircleIcon />} label="Asistencia" isActive={currentView === View.Attendance} onClick={() => navigateTo(View.Attendance)} />
                </nav>
            </aside>

            {/* Main Content */}
            <main className="flex-1 p-4 md:p-8 pb-20 md:pb-8 overflow-y-auto">
                {renderView()}
            </main>

            {/* Bottom Navigation for Mobile */}
            <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-gray-800 border-t border-gray-700 flex justify-around p-2">
                <BottomNavItem icon={<HomeIcon />} label="Dashboard" isActive={currentView === View.Dashboard} onClick={() => navigateTo(View.Dashboard)} />
                <BottomNavItem icon={<UsersIcon />} label="Alumnos" isActive={currentView === View.Students || currentView === View.StudentDetail} onClick={() => navigateTo(View.Students)} />
                <BottomNavItem icon={<CheckCircleIcon />} label="Asistencia" isActive={currentView === View.Attendance} onClick={() => navigateTo(View.Attendance)} />
            </nav>
        </div>
    );
};


// Helper components defined outside App component
interface NavItemProps {
    icon: React.ReactElement<{ className?: string }>;
    label: string;
    isActive: boolean;
    onClick: () => void;
}

const NavItem: React.FC<NavItemProps> = ({ icon, label, isActive, onClick }) => (
    <button
        onClick={onClick}
        className={`flex items-center space-x-3 p-3 rounded-lg text-left w-full transition-colors duration-200 ${
            isActive ? 'bg-cyan-500 text-white shadow-lg' : 'text-gray-300 hover:bg-gray-700 hover:text-white'
        }`}
    >
        {React.cloneElement(icon, { className: 'w-6 h-6' })}
        <span className="font-medium">{label}</span>
    </button>
);

const BottomNavItem: React.FC<NavItemProps> = ({ icon, label, isActive, onClick }) => (
    <button
        onClick={onClick}
        className={`flex flex-col items-center justify-center w-full transition-colors duration-200 p-1 rounded-md ${
            isActive ? 'text-cyan-400' : 'text-gray-400 hover:text-cyan-400'
        }`}
    >
        {React.cloneElement(icon, { className: 'w-6 h-6 mb-1' })}
        <span className="text-xs font-medium">{label}</span>
    </button>
);

const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A';
    try {
        return new Date(dateString).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    } catch(e) {
        return 'Fecha inválida';
    }
};

const getMembershipStatus = (student: Student): { status: 'active' | 'expiring' | 'expired' | 'frozen'; text: string; endDate: string } => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (!student.memberships || student.memberships.length === 0) {
        return { status: 'expired', text: 'Sin membresía', endDate: '' };
    }

    const latestMembership = student.memberships.reduce((latest, current) =>
        new Date(current.endDate) > new Date(latest.endDate) ? current : latest
    );
    
    if (latestMembership.status === 'frozen') {
        return { status: 'frozen', text: 'Congelada', endDate: formatDate(latestMembership.endDate) };
    }

    const endDate = new Date(latestMembership.endDate);
    endDate.setHours(0, 0, 0, 0);

    const timeDiff = endDate.getTime() - today.getTime();
    const dayDiff = Math.ceil(timeDiff / (1000 * 3600 * 24)) +1;

    if (dayDiff < 0) {
        return { status: 'expired', text: `Vencida`, endDate: formatDate(latestMembership.endDate) };
    }
    if (dayDiff <= 7) {
        return { status: 'expiring', text: `Vence en ${dayDiff} día(s)`, endDate: formatDate(latestMembership.endDate) };
    }
    return { status: 'active', text: 'Activa', endDate: formatDate(latestMembership.endDate) };
};


// Dashboard Component
const Dashboard: React.FC<{ students: Student[], navigateTo: (view: View, studentId?: string) => void, onGenerateReminder: (name: string, date: string) => void }> = ({ students, navigateTo, onGenerateReminder }) => {
    const expiringSoon = useMemo(() => {
        return students
            .map(s => ({ student: s, status: getMembershipStatus(s) }))
            .filter(item => item.status.status === 'expiring' || item.status.status === 'expired')
            .sort((a,b) => new Date(a.status.endDate).getTime() - new Date(b.status.endDate).getTime());
    }, [students]);

    const activeCount = useMemo(() => students.filter(s => getMembershipStatus(s).status === 'active').length, [students]);

    return (
        <div className="space-y-8">
            <h1 className="text-3xl md:text-4xl font-bold text-white">Dashboard</h1>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-gray-800 p-6 rounded-lg shadow-lg flex items-center space-x-4">
                    <div className="bg-cyan-500 p-3 rounded-full"><UsersIcon className="w-8 h-8 text-white"/></div>
                    <div>
                        <p className="text-gray-400 text-sm">Total de Alumnos</p>
                        <p className="text-3xl font-bold text-white">{students.length}</p>
                    </div>
                </div>
                 <div className="bg-gray-800 p-6 rounded-lg shadow-lg flex items-center space-x-4">
                    <div className="bg-green-500 p-3 rounded-full"><UsersIcon className="w-8 h-8 text-white"/></div>
                    <div>
                        <p className="text-gray-400 text-sm">Membresías Activas</p>
                        <p className="text-3xl font-bold text-white">{activeCount}</p>
                    </div>
                </div>
                 <div className="bg-gray-800 p-6 rounded-lg shadow-lg flex items-center space-x-4">
                    <div className="bg-yellow-500 p-3 rounded-full"><UsersIcon className="w-8 h-8 text-white"/></div>
                    <div>
                        <p className="text-gray-400 text-sm">Por Vencer/Vencidas</p>
                        <p className="text-3xl font-bold text-white">{expiringSoon.length}</p>
                    </div>
                </div>
            </div>

            <div className="bg-gray-800 p-6 rounded-lg shadow-lg">
                <h2 className="text-xl font-bold text-white mb-4">Recordatorios de Pago</h2>
                {expiringSoon.length > 0 ? (
                    <div className="space-y-4">
                        {expiringSoon.map(({ student, status }) => (
                            <div key={student.id} className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-gray-700 p-4 rounded-lg">
                                <div className="flex items-center space-x-4 mb-3 sm:mb-0">
                                    <img src={student.photoUrl} alt={student.name} className="w-12 h-12 rounded-full object-cover"/>
                                    <div>
                                        <p className="font-semibold text-white">{student.name}</p>
                                        <p className={`text-sm ${status.status === 'expired' ? 'text-red-400' : 'text-yellow-400'}`}>
                                            {status.text} - {status.endDate}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => onGenerateReminder(student.name, status.endDate)}
                                    className="flex items-center space-x-2 text-sm bg-gray-600 hover:bg-cyan-600 text-white font-semibold py-2 px-3 rounded-lg transition-colors w-full sm:w-auto justify-center">
                                    <SparklesIcon className="w-4 h-4" />
                                    <span>Generar Recordatorio</span>
                                </button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-gray-400">No hay membresías por vencer pronto.</p>
                )}
            </div>
        </div>
    );
};

// StudentList Component
const StudentList: React.FC<{ students: Student[], navigateTo: (view: View, studentId: string) => void, onAddStudentClick: () => void }> = ({ students, navigateTo, onAddStudentClick }) => {
    const statusColors = {
        active: 'bg-green-500',
        expiring: 'bg-yellow-500',
        expired: 'bg-red-500',
        frozen: 'bg-blue-500',
    };
    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-3xl md:text-4xl font-bold text-white">Alumnos</h1>
                <button onClick={onAddStudentClick} className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2 px-4 rounded-lg">
                    Inscribir Alumno
                </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {students.map(student => {
                    const status = getMembershipStatus(student);
                    return (
                        <div key={student.id} onClick={() => navigateTo(View.StudentDetail, student.id)} className="bg-gray-800 rounded-lg shadow-lg overflow-hidden cursor-pointer transform hover:scale-105 transition-transform duration-200">
                            <img src={student.photoUrl} alt={student.name} className="w-full h-48 object-cover"/>
                            <div className="p-4">
                                <h3 className="text-lg font-bold text-white">{student.name}</h3>
                                <div className="flex items-center mt-2">
                                    <span className={`h-3 w-3 rounded-full mr-2 ${statusColors[status.status]}`}></span>
                                    <p className="text-sm text-gray-300">{status.text}</p>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

// StudentDetail Component
const StudentDetail: React.FC<{ student: Student, onRenew: (studentId: string) => void, navigateTo: (view: View) => void, onFreezeToggle: (action: 'freeze' | 'unfreeze') => void }> = ({ student, onRenew, navigateTo, onFreezeToggle }) => {
    const status = getMembershipStatus(student);
    const lastMembership = student.memberships.length > 0 ? student.memberships.reduce((latest, current) => new Date(current.endDate) > new Date(latest.endDate) ? current : latest) : null;
    const isFrozen = lastMembership?.status === 'frozen';
    
    const monthlyAttendanceCount = useMemo(() => {
        const currentMonth = new Date().getUTCMonth();
        const currentYear = new Date().getUTCFullYear();
        return student.attendance.filter(record => {
            const recordDate = new Date(record.date);
            return recordDate.getUTCMonth() === currentMonth && 
                   recordDate.getUTCFullYear() === currentYear &&
                   (record.status === 'present' || record.status === 'makeup');
        }).length;
    }, [student.attendance]);

    const statusColors = {
        active: 'bg-green-500',
        expiring: 'bg-yellow-500',
        expired: 'bg-red-500',
        frozen: 'bg-blue-500',
    };

    return (
        <div className="space-y-6">
            <button onClick={() => navigateTo(View.Students)} className="text-cyan-400 hover:text-cyan-300 mb-4">&larr; Volver a la lista</button>
            <div className="bg-gray-800 p-6 rounded-lg shadow-lg flex flex-col md:flex-row items-center space-y-4 md:space-y-0 md:space-x-6">
                <img src={student.photoUrl} alt={student.name} className="w-32 h-32 rounded-full object-cover border-4 border-cyan-500"/>
                <div className="text-center md:text-left">
                    <h1 className="text-3xl font-bold text-white">{student.name}</h1>
                    <p className="text-gray-400">Inscrito el: {formatDate(student.enrollmentDate)}</p>
                    <div className="flex items-center mt-2 justify-center md:justify-start">
                        <span className={`h-3 w-3 rounded-full mr-2 ${statusColors[status.status]}`}></span>
                        <p className="text-sm text-gray-300">{status.text} {status.endDate && `- Vence el ${status.endDate}`}</p>
                    </div>
                </div>
                 <div className="flex flex-col sm:flex-row gap-2 md:ml-auto mt-4 md:mt-0">
                    {lastMembership && (
                        <button onClick={() => onFreezeToggle(isFrozen ? 'unfreeze' : 'freeze')} className={`font-bold py-2 px-4 rounded-lg flex items-center justify-center gap-2 ${isFrozen ? 'bg-blue-600 hover:bg-blue-700' : 'bg-yellow-600 hover:bg-yellow-700'} text-white`}>
                           {isFrozen ? <PlayIcon className="w-5 h-5" /> : <PauseIcon className="w-5 h-5" />}
                           {isFrozen ? 'Reactivar' : 'Congelar'}
                        </button>
                    )}
                    {lastMembership && (
                        <button onClick={() => onRenew(student.id)} className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg">
                            Registrar Pago / Renovar
                        </button>
                    )}
                 </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-gray-800 p-6 rounded-lg shadow-lg">
                    <h2 className="text-xl font-bold text-white mb-4">Información Personal</h2>
                     <ul className="space-y-3 text-gray-300 text-sm">
                        <li className="flex flex-col"><span className="font-semibold text-gray-100">Documento:</span> {student.idDocument || 'N/A'}</li>
                        <li className="flex flex-col"><span className="font-semibold text-gray-100">Fecha de Nacimiento:</span> {formatDate(student.dob)}</li>
                        <li className="flex flex-col"><span className="font-semibold text-gray-100">Celular:</span> {student.phone || 'N/A'}</li>
                        {student.guardian && (
                            <>
                                <li className="flex flex-col pt-2 mt-2 border-t border-gray-700">
                                    <span className="font-semibold text-gray-100">Responsable:</span> {student.guardian}
                                </li>
                                {student.guardianPhone && (
                                    <li className="flex flex-col">
                                        <span className="font-semibold text-gray-100">Celular del Responsable:</span> {student.guardianPhone}
                                    </li>
                                )}
                            </>
                        )}
                    </ul>
                </div>
                
                 <div className="bg-gray-800 p-6 rounded-lg shadow-lg">
                    <h2 className="text-xl font-bold text-white mb-4">Historial de Congelaciones</h2>
                    <ul className="space-y-2 max-h-64 overflow-y-auto">
                        {lastMembership?.freezeHistory && [...lastMembership.freezeHistory].reverse().map((fh, index) => (
                            <li key={index} className="bg-gray-700 p-3 rounded-md text-sm">
                                {fh.unfreezeDate 
                                    ? <p><span className="font-semibold">Congelado:</span> {formatDate(fh.freezeDate)} a {formatDate(fh.unfreezeDate)}</p>
                                    : <p className="text-blue-300"><span className="font-semibold">Actualmente Congelado desde:</span> {formatDate(fh.freezeDate)}</p>
                                }
                            </li>
                        ))}
                        {(!lastMembership?.freezeHistory || lastMembership.freezeHistory.length === 0) && <p className="text-gray-400 text-sm">Sin registros de congelación.</p>}
                    </ul>
                </div>

                <div className="bg-gray-800 p-6 rounded-lg shadow-lg">
                    <h2 className="text-xl font-bold text-white mb-4">Resumen Mensual</h2>
                    <div className="bg-gray-700 p-4 rounded-lg flex items-center justify-center text-center">
                        <div>
                            <p className="text-4xl font-bold text-cyan-400">{monthlyAttendanceCount}</p>
                            <p className="text-sm text-gray-300">Clases Asistidas (este mes)</p>
                        </div>
                    </div>
                </div>


                <div className="bg-gray-800 p-6 rounded-lg shadow-lg lg:col-span-3">
                     <h2 className="text-xl font-bold text-white mb-4">Historial de Membresías</h2>
                    <ul className="space-y-2 max-h-64 overflow-y-auto">
                        {[...student.memberships].reverse().map(mem => (
                            <li key={mem.id} className="bg-gray-700 p-3 rounded-md text-sm">
                                <span className="font-semibold">Del {formatDate(mem.startDate)} al {formatDate(mem.endDate)}</span>
                            </li>
                        ))}
                    </ul>
                </div>
                
                <div className="bg-gray-800 p-6 rounded-lg shadow-lg lg:col-span-3">
                    <h2 className="text-xl font-bold text-white mb-4">Registro de Asistencia</h2>
                    <ul className="space-y-2 max-h-64 overflow-y-auto">
                        {[...student.attendance].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(att => (
                            <li key={att.date} className="bg-gray-700 p-3 rounded-md text-sm flex justify-between">
                                <span className="font-semibold">{formatDate(att.date)}</span>
                                <span className={`font-bold capitalize ${att.status === 'present' ? 'text-green-400' : att.status === 'makeup' ? 'text-cyan-400' : 'text-red-400'}`}>{att.status === 'present' ? 'Presente' : att.status === 'makeup' ? 'Repuso' : 'Ausente'}</span>
                            </li>
                        ))}
                         {student.attendance.length === 0 && <p className="text-gray-400">Sin registros de asistencia.</p>}
                    </ul>
                </div>
            </div>
        </div>
    );
};

// AttendanceModal Component
const AttendanceModal: React.FC<{ 
    date: string, 
    students: Student[], 
    onSave: (data: { [studentId: string]: 'present' | 'absent' | 'makeup' }, date: string) => void,
    onClose: () => void 
}> = ({ date, students, onSave, onClose }) => {
    
    const dateObj = new Date(date);
    const dayOfWeek = dateObj.getUTCDay();
    const isMakeupDay = dayOfWeek === 6; // Saturday
    const classType = isMakeupDay ? 'Clase de Reposición' : 'Clase Regular';

    const [attendance, setAttendance] = useState<{ [studentId: string]: 'present' | 'absent' | 'makeup' }>(() => {
        const initialState: { [studentId: string]: 'present' | 'absent' | 'makeup' } = {};
        students.forEach(s => {
            const record = s.attendance.find(a => a.date === date);
            initialState[s.id] = record ? record.status : 'absent';
        });
        return initialState;
    });

    const handleToggle = (studentId: string) => {
        setAttendance(prev => {
            const currentStatus = prev[studentId];
            let nextStatus: 'present' | 'absent' | 'makeup' = 'absent';
            if (isMakeupDay) {
                nextStatus = currentStatus === 'makeup' ? 'absent' : 'makeup';
            } else {
                nextStatus = currentStatus === 'present' ? 'absent' : 'present';
            }
            return { ...prev, [studentId]: nextStatus };
        });
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-800 rounded-lg shadow-xl w-full max-w-2xl">
                <div className="p-6 max-h-[90vh] overflow-y-auto">
                    <h2 className="text-2xl font-bold text-white mb-2">Registro de Asistencia</h2>
                    <p className="text-gray-400 mb-6">{formatDate(date)} - <span className="font-semibold text-cyan-400">{classType}</span></p>
                    <div className="space-y-4">
                        {students.length > 0 ? students.map(student => (
                            <div key={student.id} className="flex items-center justify-between bg-gray-700 p-4 rounded-lg">
                                <div className="flex items-center space-x-4">
                                    <img src={student.photoUrl} alt={student.name} className="w-12 h-12 rounded-full object-cover"/>
                                    <p className="font-semibold text-white">{student.name}</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input type="checkbox"
                                           checked={attendance[student.id] === 'present' || attendance[student.id] === 'makeup'}
                                           onChange={() => handleToggle(student.id)}
                                           className="sr-only peer" />
                                    <div className="w-14 h-7 bg-gray-600 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[4px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-cyan-600"></div>
                                    <span className="ml-3 text-sm font-medium text-gray-300 w-16 text-center">
                                        {isMakeupDay ? (attendance[student.id] === 'makeup' ? 'Repone' : 'Ausente') : (attendance[student.id] === 'present' ? 'Presente' : 'Ausente')}
                                    </span>
                                </label>
                            </div>
                        )) : <p className="text-center text-gray-400">No hay alumnos con membresía activa para esta fecha.</p>}
                    </div>
                     <div className="mt-6 flex justify-end space-x-4">
                        <button type="button" onClick={onClose} className="px-4 py-2 rounded-md text-sm font-medium text-gray-300 bg-gray-600 hover:bg-gray-500">
                          Cancelar
                        </button>
                        <button onClick={() => onSave(attendance, date)} className="px-6 py-2 rounded-md text-sm font-medium text-white bg-cyan-600 hover:bg-cyan-700">
                           Guardar Asistencia
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// ScheduleCalendar Component
const ScheduleCalendar: React.FC<{ onDayClick: (date: string) => void }> = ({ onDayClick }) => {
    const [date, setDate] = useState(new Date());

    const changeMonth = (offset: number) => {
        setDate(prevDate => {
            const newDate = new Date(prevDate);
            newDate.setDate(1); // Set to the first day to avoid month skipping issues
            newDate.setMonth(newDate.getMonth() + offset);
            return newDate;
        });
    };

    const monthName = date.toLocaleString('es-ES', { month: 'long', timeZone: 'UTC' });
    const year = date.getUTCFullYear();
    const daysInMonth = new Date(date.getUTCFullYear(), date.getUTCMonth() + 1, 0).getUTCDate();
    const firstDayOfMonth = new Date(date.getUTCFullYear(), date.getUTCMonth(), 1).getUTCDay();
    const days = [];

    for (let i = 0; i < firstDayOfMonth; i++) {
        days.push(<div key={`blank-${i}`} className="border-r border-b border-gray-700 min-h-[6rem]"></div>);
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const currentDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), day));
        const dayOfWeek = currentDate.getUTCDay();
        const isClassDay = [1, 3, 5, 6].includes(dayOfWeek); // Mon, Wed, Fri, Sat
        
        let dayClass = 'p-2 text-left border-r border-b border-gray-700 text-white min-h-[6rem] flex flex-col';
        let event = null;
        
        if (isClassDay) {
            dayClass += ' transition-colors duration-200 cursor-pointer hover:bg-gray-600';
        }

        if ([1, 3, 5].includes(dayOfWeek)) { // Mon, Wed, Fri
            dayClass += ' bg-cyan-900/50';
            event = <div className="text-xs font-semibold text-cyan-300 mt-1 p-1 bg-cyan-500/20 rounded-md">Clase Regular</div>;
        } else if (dayOfWeek === 6) { // Saturday
            dayClass += ' bg-yellow-900/50';
            event = <div className="text-xs font-semibold text-yellow-300 mt-1 p-1 bg-yellow-500/20 rounded-md">Reposición</div>;
        }

        days.push(
            <div 
                key={day} 
                className={dayClass}
                onClick={() => isClassDay && onDayClick(currentDate.toISOString().split('T')[0])}
            >
                <span className="font-bold">{day}</span>
                {event}
            </div>
        );
    }
    
    const weekdays = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

    return (
        <div className="space-y-6">
            <h1 className="text-3xl md:text-4xl font-bold text-white">Calendario de Asistencia</h1>
            <div className="bg-gray-800 p-4 md:p-6 rounded-lg shadow-lg">
                <div className="flex justify-between items-center mb-4">
                    <button onClick={() => changeMonth(-1)} className="p-2 rounded-full bg-gray-700 hover:bg-gray-600 transition-colors">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path></svg>
                    </button>
                    <h2 className="text-xl font-bold text-white capitalize">{monthName} {year}</h2>
                    <button onClick={() => changeMonth(1)} className="p-2 rounded-full bg-gray-700 hover:bg-gray-600 transition-colors">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path></svg>
                    </button>
                </div>
                <div className="grid grid-cols-7 text-center font-semibold text-gray-300 border-t border-l border-gray-700">
                    {weekdays.map(day => <div key={day} className="py-2 border-r border-b border-gray-700">{day}</div>)}
                </div>
                 <div className="grid grid-cols-7 text-sm border-l border-gray-700">
                    {days}
                </div>
                <div className="mt-4 text-center text-sm text-gray-400">
                    <p>Haz clic en un día de clase para registrar la asistencia.</p>
                </div>
                <div className="mt-6 flex flex-col sm:flex-row justify-center items-center space-y-2 sm:space-y-0 sm:space-x-6 text-sm text-gray-300">
                    <div className="flex items-center"><span className="w-4 h-4 bg-cyan-900/50 rounded-full mr-2 border border-cyan-500"></span> Clase Regular (Lun, Mié, Vie)</div>
                    <div className="flex items-center"><span className="w-4 h-4 bg-yellow-900/50 rounded-full mr-2 border border-yellow-500"></span> Clase de Reposición (Sáb)</div>
                </div>
            </div>
        </div>
    );
};

const FreezeUnfreezeModal: React.FC<{
    action: 'freeze' | 'unfreeze';
    onClose: () => void;
    onConfirm: (date: string) => void;
}> = ({ action, onClose, onConfirm }) => {
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);

    const title = action === 'freeze' ? 'Congelar Membresía' : 'Reactivar Membresía';
    const description = action === 'freeze' 
        ? 'Selecciona la fecha de inicio de la congelación. La membresía se pausará desde este día.'
        : 'Selecciona la fecha de reactivación. La fecha de vencimiento se extenderá automáticamente.';
    const buttonText = action === 'freeze' ? 'Confirmar Congelación' : 'Confirmar Reactivación';
    
    const handleSubmit = () => {
        if (date) {
            onConfirm(date);
        }
    }

    return (
         <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-800 rounded-lg shadow-xl w-full max-w-md p-6">
                <h2 className="text-xl font-bold text-white mb-2">{title}</h2>
                <p className="text-gray-400 text-sm mb-6">{description}</p>
                <div>
                  <label htmlFor="actionDate" className="block text-sm font-medium text-gray-300 mb-2">Fecha</label>
                  <input type="date" id="actionDate" value={date} onChange={(e) => setDate(e.target.value)} className="w-full bg-gray-700 border border-gray-600 text-white rounded-md p-2 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500" required />
                </div>
                <div className="mt-6 flex justify-end space-x-4">
                    <button onClick={onClose} className="px-4 py-2 rounded-md text-sm font-medium text-gray-300 bg-gray-600 hover:bg-gray-500">
                        Cancelar
                    </button>
                    <button onClick={handleSubmit} className={`px-4 py-2 rounded-md text-sm font-medium text-white ${action === 'freeze' ? 'bg-yellow-600 hover:bg-yellow-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
                        {buttonText}
                    </button>
                </div>
            </div>
        </div>
    );
};


const ReminderModal: React.FC<{ studentName: string; message: string; isGenerating: boolean; onClose: () => void; }> = ({ studentName, message, isGenerating, onClose }) => {
    const handleCopy = () => {
        navigator.clipboard.writeText(message);
        alert('Mensaje copiado!');
    };
    
    return (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-800 rounded-lg shadow-xl w-full max-w-md p-6">
                <h2 className="text-xl font-bold text-white mb-4">Recordatorio para {studentName}</h2>
                <div className="bg-gray-700 p-4 rounded-md mb-6 min-h-[120px] flex items-center justify-center">
                    {isGenerating ? 
                        <div className="animate-pulse text-gray-400">Generando...</div> : 
                        <p className="text-gray-200 whitespace-pre-wrap">{message}</p>
                    }
                </div>
                <div className="flex justify-end space-x-4">
                    <button onClick={onClose} className="px-4 py-2 rounded-md text-sm font-medium text-gray-300 bg-gray-600 hover:bg-gray-500">
                        Cerrar
                    </button>
                    {!isGenerating && (
                         <button onClick={handleCopy} className="px-4 py-2 rounded-md text-sm font-medium text-white bg-cyan-600 hover:bg-cyan-700">
                            Copiar Mensaje
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export default App;