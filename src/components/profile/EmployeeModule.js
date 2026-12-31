function computeAgeFromDob(dob) {
  if (!dob) return '-';
  const clean = String(dob).trim();
  const digits = clean.replace(/\D/g, '');
  let birthDate = null;
  if (digits.length === 8 && (clean.includes('/') || clean.includes('-'))) {
    if (clean.includes('/')) {
      const parts = clean.split('/');
      if (parts[0].length === 4) birthDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      else birthDate = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    } else if (clean.includes('-')) {
      const parts = clean.split('-');
      if (parts[0].length === 4) birthDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      else birthDate = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    }
  } else {
    const d = new Date(clean);
    if (!isNaN(d.getTime())) birthDate = d;
  }
  if (!birthDate || isNaN(birthDate.getTime())) return '-';
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
  return (age >= 0 && age < 120) ? String(age) : '-';
}

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { BASE_URL } from '../../config';
import AppHeader from './AppHeader';
import AppFooter from './AppFooter';
import { useAuth } from '../../context/AuthContext';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { API_ENDPOINTS } from '../../config';
import './Dashboard.css';

// Canonical Lists as specifically defined:
// Active (11): Aishwarya, Santosh Dodda, Shobha, Namith, Rakesh, Ashwini, Bhoomika, Supriya, Deekshitha, Tejaswini, Sahana
const ACTIVE_EMPLOYEE_IDS = ['20254', '20253', '20255', '20258', '202512', '202521', '202523', '202520', '202511', '202517', '202516'];

// Resigned (8 confirmed, Akil & Sonu pending HR/Admin confirmation):
// Anuprasad, Vishalakshi, Rakshitha, Varun, Faraz, Imsha, Shubha, Ramya
const RESIGNED_EMPLOYEE_IDS = ['202510', '20256', '202518', '202513', '20257', '20259', '202525', '202524'];

export default function EmployeeModule() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDept, setSelectedDept] = useState('Departments');
  const [winWidth, setWinWidth] = useState(window.innerWidth);
  const [mobileDropdownOpen, setMobileDropdownOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState(null);
  const [profileDetails, setProfileDetails] = useState({});
  const [loadingProfileId, setLoadingProfileId] = useState(null);
  const [activeTab, setActiveTab] = useState('active'); // 'active' | 'resigned'

  const handleCardClick = async (emp) => {
    const empId = String(emp.id || emp.employee_id || emp.EmpID || '').trim();
    if (!empId) return;

    if (selectedEmpId === empId) {
      setSelectedEmpId(null);
      return;
    }

    setSelectedEmpId(empId);

    if (profileDetails[empId]) return;

    // Check cached profile in sessionStorage
    const cacheKeyHr = 'profile_cache_hr_' + empId;
    const cacheKeyPm = 'profile_cache_pm_' + empId;
    let cached = null;
    try {
      const rawCached = sessionStorage.getItem(cacheKeyHr) || sessionStorage.getItem(cacheKeyPm);
      if (rawCached) cached = JSON.parse(rawCached);
    } catch (e) {}

    if (cached) {
      const rawAge = cached.age || cached.Age;
      const rawDob = cached.date_of_birth || cached.dob || cached.DateOfBirth;
      const calcAge = rawAge && String(rawAge).trim() !== '' ? String(rawAge).trim() : computeAgeFromDob(rawDob);

      setProfileDetails(prev => ({
        ...prev,
        [empId]: {
          name: cached.emp_name || cached.name || cached.base_name || emp.name || '-',
          gender: cached.gender || cached.Gender || '-',
          age: calcAge || '-',
          bloodGroup: cached.blood_group || cached.bloodgroup || cached.BloodGroup || '-',
          emergencyContact: cached.emergency_contact_no || cached.emergency_contact || cached.emergencyContactNo || '-'
        }
      }));
    }

    setLoadingProfileId(empId);
    try {
      const token = user?.token || localStorage.getItem('token');
      const res = await fetch(`${BASE_URL}/api/employee-profile/${empId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (res.ok) {
        const resp = await res.json();
        let p = resp.data || resp.profile || resp.record || resp;
        if (Array.isArray(p)) p = p[0];

        if (p && typeof p === 'object') {
          const rawAge = p.age || p.Age;
          const rawDob = p.date_of_birth || p.dob || p.DateOfBirth;
          const calcAge = rawAge && String(rawAge).trim() !== '' ? String(rawAge).trim() : computeAgeFromDob(rawDob);

          const info = {
            name: p.emp_name || p.name || p.base_name || emp.name || '-',
            gender: p.gender || p.Gender || '-',
            age: calcAge || '-',
            bloodGroup: p.blood_group || p.bloodgroup || p.BloodGroup || '-',
            emergencyContact: p.emergency_contact_no || p.emergency_contact || p.emergencyContactNo || '-'
          };

          setProfileDetails(prev => ({ ...prev, [empId]: info }));
        }
      }
    } catch (err) {
      console.error('Error fetching employee details:', err);
    } finally {
      setLoadingProfileId(null);
    }
  };

  useEffect(() => {
    const handleResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const fetchEmployees = async () => {
      if (!user?.token) return;
      try {
        const response = await fetch(`${API_ENDPOINTS.USERS}?include_inactive=true`, {
          headers: { 'Authorization': `Bearer ${user.token}` }
        });
        if (response.ok) {
          const data = await response.json();
          const rawUsers = Array.isArray(data) ? data : (data?.data || []);
          // Exclude CEO (20250), deduplicate by employee ID, and normalize names
          const uniqueMap = new Map();
          rawUsers.forEach(emp => {
            const empId = String(emp.employee_id || emp.id || emp.EmpID || '').trim();
            if (!empId || empId === '20250') return;
            const normalizedEmp = empId === '202512' ? { ...emp, name: 'Rakesh Gowda H N' } : emp;
            if (!uniqueMap.has(empId)) {
              uniqueMap.set(empId, normalizedEmp);
            }
          });
          setEmployees(Array.from(uniqueMap.values()));
        }
      } catch (err) {
        console.error('Employee fetch error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchEmployees();
  }, [user]);

  // Separate employees into Active and Resigned lists
  const activeEmployeesList = employees.filter(emp => {
    const s = String(emp.status || '').toLowerCase().trim();
    if (s === 'active') return true;
    if (s === 'resigned' || s === 'inactive' || s === 'relieved' || s === 'terminated' || s === 'former') return false;
    const empId = String(emp.id || emp.employee_id || emp.EmpID || '').trim();
    if (ACTIVE_EMPLOYEE_IDS.includes(empId)) return true;
    if (RESIGNED_EMPLOYEE_IDS.includes(empId)) return false;
    return true;
  });

  const resignedEmployeesList = employees.filter(emp => {
    const s = String(emp.status || '').toLowerCase().trim();
    if (s === 'resigned' || s === 'inactive' || s === 'relieved' || s === 'terminated' || s === 'former') return true;
    if (s === 'active') return false;
    const empId = String(emp.id || emp.employee_id || emp.EmpID || '').trim();
    if (RESIGNED_EMPLOYEE_IDS.includes(empId)) return true;
    if (ACTIVE_EMPLOYEE_IDS.includes(empId)) return false;
    return false;
  });

  const currentCategoryList = activeTab === 'active' ? activeEmployeesList : resignedEmployeesList;

  const filteredEmployees = currentCategoryList.filter(emp => {
    const matchesSearch = emp.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDept = selectedDept === 'Departments' ||
      (emp.role && emp.role.toLowerCase().includes(selectedDept.toLowerCase())) ||
      (emp.team && emp.team.toLowerCase().includes(selectedDept.toLowerCase()));

    return matchesSearch && matchesDept;
  });

  const exportToPDF = () => {
    const doc = new jsPDF();

    // Add Title
    doc.setFontSize(22);
    doc.setTextColor(30, 41, 59);
    doc.text(`Employees of NBT (${activeTab === 'active' ? 'Active' : 'Resigned'})`, 14, 22);

    // Add Subtitle
    doc.setFontSize(11);
    doc.setTextColor(100, 116, 139);
    doc.text(`Total Count: ${filteredEmployees.length}`, 14, 30);
    doc.text(`Category: ${activeTab === 'active' ? 'Active Employees' : 'Resigned Employees'}`, 14, 36);
    doc.text(`Generated on: ${new Date().toLocaleString('en-GB')}`, 14, 42);

    const cleanText = (str) => {
      if (!str) return 'N/A';
      return String(str)
        .replace(/[\u200B-\u200D\uFEFF]/g, '') // remove zero-width spaces
        .replace(/[^\x20-\x7E\s]/g, '') // remove non-ASCII/weird character spacing
        .replace(/\s+/g, ' ')
        .trim();
    };

    const tableColumn = ["ID", "Name", "Role", "Team", "Email", "Status"];
    const tableRows = filteredEmployees.map(emp => [
      cleanText(emp.id),
      cleanText(emp.name),
      cleanText(emp.role),
      cleanText(emp.team),
      cleanText(emp.email),
      cleanText(activeTab === 'active' ? 'Active' : 'Resigned').toUpperCase()
    ]);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 50,
      styles: {
        fontSize: 8.5,
        cellPadding: { top: 5, bottom: 5, left: 3, right: 3 },
        valign: 'middle',
        overflow: 'ellipsize'
      },
      columnStyles: {
        0: { cellWidth: 16, halign: 'center' }, // ID
        1: { cellWidth: 35 },                   // Name
        2: { cellWidth: 40 },                   // Role
        3: { cellWidth: 35 },                   // Team
        4: { cellWidth: 'auto' },               // Email
        5: { cellWidth: 20, halign: 'center' }  // Status
      },
      headStyles: { fillColor: [49, 99, 170], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 12, right: 12 }
    });

    doc.save(`Employees_of_NBT_${activeTab}.pdf`);
  };

  return (
    <div className="hr-dashboard-container">
      <AppHeader />

      <main className="dashboard-content" style={{ paddingBottom: '100px', padding: winWidth < 480 ? '12px 14px' : '20px', marginTop: winWidth < 768 ? '70px' : '85px' }}>
        <header className="section-header" style={{ marginBottom: winWidth < 480 ? '15px' : '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: winWidth < 480 ? '8px' : '15px', flexWrap: 'wrap' }}>
            <button
              onClick={() => navigate(-1)}
              style={{ background: 'white', padding: '10px', borderRadius: '12px', border: '1px solid #e2e8f0', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}
            >
              <ArrowLeft size={18} color="#64748b" />
            </button>
            <div>
              <h1 style={{ fontSize: winWidth < 480 ? '20px' : (winWidth < 600 ? '22px' : '26px'), fontWeight: '800', color: '#1e293b', margin: 0 }}>Total Employees</h1>
              <p style={{ color: '#64748b', fontSize: winWidth < 480 ? '11px' : (winWidth < 600 ? '13px' : '15px'), margin: '2px 0 0 0' }}>
                Showing {currentCategoryList.length} {activeTab === 'active' ? 'Active' : 'Resigned'} members
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', width: winWidth < 600 ? '100%' : 'auto', marginTop: winWidth < 480 ? '12px' : '0' }}>
            <button
              onClick={exportToPDF}
              className="btn-outline"
              style={{ flex: winWidth < 600 ? 1 : 'none', justifyContent: 'center', padding: winWidth < 480 ? '8px' : '10px', fontSize: winWidth < 480 ? '12px' : '13px' }}
            >
              Export PDF
            </button>
          </div>
        </header>

        {/* Category Tabs: Active Employees vs Resigned Employees */}
        <div style={{
          display: 'flex',
          gap: '12px',
          marginBottom: winWidth < 480 ? '16px' : '20px',
          borderBottom: '2px solid #e2e8f0',
          paddingBottom: '8px'
        }}>
          <button
            onClick={() => {
              setActiveTab('active');
              setSelectedEmpId(null);
            }}
            style={{
              padding: winWidth < 480 ? '8px 14px' : '10px 20px',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'active' ? '#1e3a8a' : 'transparent',
              color: activeTab === 'active' ? '#ffffff' : '#475569',
              fontWeight: '700',
              fontSize: winWidth < 480 ? '13px' : '14px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              transition: 'all 0.2s ease'
            }}
          >
            <span>Active Employees</span>
            <span style={{
              background: activeTab === 'active' ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
              color: activeTab === 'active' ? '#ffffff' : '#334155',
              padding: '2px 8px',
              borderRadius: '20px',
              fontSize: '11px',
              fontWeight: '800'
            }}>
              {activeEmployeesList.length}
            </span>
          </button>

          <button
            onClick={() => {
              setActiveTab('resigned');
              setSelectedEmpId(null);
            }}
            style={{
              padding: winWidth < 480 ? '8px 14px' : '10px 20px',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'resigned' ? '#1e3a8a' : 'transparent',
              color: activeTab === 'resigned' ? '#ffffff' : '#475569',
              fontWeight: '700',
              fontSize: winWidth < 480 ? '13px' : '14px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              transition: 'all 0.2s ease'
            }}
          >
            <span>Resigned Employees</span>
            <span style={{
              background: activeTab === 'resigned' ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
              color: activeTab === 'resigned' ? '#ffffff' : '#334155',
              padding: '2px 8px',
              borderRadius: '20px',
              fontSize: '11px',
              fontWeight: '800'
            }}>
              {resignedEmployeesList.length}
            </span>
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div style={{ marginBottom: winWidth < 480 ? '16px' : '32px', display: 'flex', gap: winWidth < 480 ? '8px' : '16px', flexDirection: winWidth < 600 ? 'column' : 'row' }}>
          <div style={{ flex: winWidth < 600 ? 'unset' : '1 1 300px', width: '100%', position: 'relative' }}>
            <span style={{ position: 'absolute', left: '16px', top: winWidth < 480 ? '10px' : '14px', fontSize: winWidth < 480 ? '14px' : '18px' }}>🔍</span>
            <input
              type="text"
              placeholder="Search name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="form-input"
              style={{
                paddingLeft: '44px',
                paddingTop: winWidth < 480 ? '10px' : '14px',
                paddingBottom: winWidth < 480 ? '10px' : '14px',
                fontSize: winWidth < 480 ? '13px' : '14px',
                boxShadow: 'var(--shadow-sm)'
              }}
            />
          </div>
          {winWidth < 768 ? (
            <div style={{ position: 'relative', width: '100%' }}>
              <div
                onClick={() => setMobileDropdownOpen(!mobileDropdownOpen)}
                style={{
                  width: '100%', padding: '12px 16px', borderRadius: '16px', border: '1.5px solid #e2e8f0',
                  backgroundColor: 'white', color: '#0B1E3F', fontSize: '14px', fontWeight: '800',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer',
                  boxSizing: 'border-box'
                }}
              >
                <span>{selectedDept === 'Departments' ? 'All Roles' : selectedDept}</span>
                <ChevronDown size={14} color="#64748b" style={{ transform: mobileDropdownOpen ? 'rotate(180deg)' : 'none', transition: '0.2s', flexShrink: 0 }} />
              </div>
              {mobileDropdownOpen && (
                <div style={{
                  position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '8px',
                  backgroundColor: 'white', border: '1.5px solid #e2e8f0', borderRadius: '16px',
                  maxHeight: '250px', overflowY: 'auto', zIndex: 10000, boxShadow: '0 10px 25px rgba(0,0,0,0.1)'
                }}>
                  {[
                    { val: 'Departments', label: 'All Roles' },
                    { val: 'Project Manager', label: 'Project Manager' },
                    { val: 'Lead Software Engineer', label: 'Lead Software Engineer' },
                    { val: 'Junior Software Engineer', label: 'Junior Software Engineer' },
                    { val: 'Marketing Team Lead', label: 'Marketing Team Lead' },
                    { val: 'Human Resource', label: 'Human Resource' },
                    { val: 'Technical Support Engineer', label: 'Technical Support Engineer' }
                  ].map((role, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        setSelectedDept(role.val);
                        setMobileDropdownOpen(false);
                      }}
                      style={{
                        padding: '12px 16px', borderBottom: '1px solid #f1f5f9', fontSize: '14px', fontWeight: '700',
                        color: '#0B1E3F', cursor: 'pointer', backgroundColor: selectedDept === role.val ? '#f8fafc' : 'white'
                      }}
                    >
                      {role.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="form-select"
              style={{
                width: winWidth < 600 ? '100%' : 'auto',
                padding: winWidth < 480 ? '10px' : '12px',
                fontSize: winWidth < 480 ? '13px' : '14px',
                minWidth: '200px'
              }}
            >
              <option value="Departments">All Roles</option>
              <option value="Project Manager">Project Manager</option>
              <option value="Lead Software Engineer">Lead Software Engineer</option>
              <option value="Junior Software Engineer">Junior Software Engineer</option>
              <option value="Marketing Team Lead">Marketing Team Lead</option>
              <option value="Human Resource">Human Resource</option>
              <option value="Technical Support Engineer">Technical Support Engineer</option>
            </select>
          )}
        </div>

        {/* Employee Grid */}
        <section className="dashboard-section animate-fade-in" style={{ padding: '0', background: 'transparent', border: 'none', boxShadow: 'none' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
              <Loader2 size={32} className="animate-spin" style={{ margin: '0 auto 12px' }} />
              <div>Loading employees...</div>
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#64748b', background: '#fff', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
              No {activeTab === 'active' ? 'active' : 'resigned'} employees found matching your criteria.
            </div>
          ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: winWidth > 1400
              ? 'repeat(3, 1fr)'
              : (winWidth > 1100 ? 'repeat(2, 1fr)' : `repeat(auto-fit, minmax(${winWidth < 480 ? '100%' : '350px'}, 1fr))`),
            gap: '32px',
            justifyContent: 'center',
            width: '100%',
            maxWidth: '100%',
            margin: '0 auto'
          }}>
            {filteredEmployees.map((emp, i) => {
              const empId = String(emp.id || emp.employee_id || emp.EmpID || '').trim();
              const isSelected = selectedEmpId === empId;
              const details = profileDetails[empId] || {
                name: emp.name || '-',
                gender: '-',
                age: '-',
                bloodGroup: '-',
                emergencyContact: '-'
              };
              const isLoading = loadingProfileId === empId;
              const isAccessBlocked = Number(emp.is_blocked) === 1 || emp.is_blocked === true || String(emp.is_blocked).toLowerCase() === 'true' || String(emp.is_blocked) === '1';

              return (
                <div
                  key={i}
                  onClick={() => handleCardClick(emp)}
                  className="team-card-static"
                  style={{
                    position: 'relative',
                    overflow: 'hidden',
                    padding: winWidth < 480 ? '20px' : '40px',
                    border: isSelected ? '2px solid #1e3a8a' : '1px solid #1e3a8a',
                    background: 'var(--white)',
                    borderRadius: 'var(--radius)',
                    boxShadow: isSelected ? '0 10px 25px -5px rgba(30, 58, 138, 0.2)' : 'var(--shadow-sm)',
                    cursor: 'pointer',
                    transition: 'all 0.25s ease'
                  }}
                >
                  <div style={{ position: 'absolute', top: winWidth < 480 ? '14px' : '18px', right: winWidth < 480 ? '14px' : '18px', color: '#64748b' }}>
                    {isSelected ? <ChevronUp size={winWidth < 480 ? 16 : 20} color="#1e3a8a" /> : <ChevronDown size={winWidth < 480 ? 16 : 20} />}
                  </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: winWidth < 480 ? '12px' : '20px', marginBottom: winWidth < 480 ? '15px' : '30px' }}>
                  <div style={{
                    width: winWidth < 480 ? '42px' : '56px',
                    height: winWidth < 480 ? '42px' : '56px',
                    borderRadius: winWidth < 480 ? '12px' : '16px',
                    background: 'var(--primary-light)', color: 'var(--primary)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: winWidth < 480 ? '18px' : '24px', fontWeight: '900'
                  }}>
                    {emp.name.charAt(0)}
                  </div>
                  <div style={{ overflow: 'hidden', flex: 1, minWidth: 0 }}>
                    <h3 style={{ fontSize: winWidth < 480 ? '16px' : '18px', fontWeight: '800', color: 'var(--secondary)', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{emp.name}</h3>
                    <div style={{ fontSize: winWidth < 480 ? '11px' : '13px', fontWeight: '700', color: 'var(--primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{emp.role}</div>
                  </div>

                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: winWidth < 480 ? '8px' : '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: winWidth < 480 ? '12px' : '14px', color: 'var(--text-muted)', overflow: 'hidden' }}>
                    <span style={{ fontSize: winWidth < 480 ? '12px' : '16px', flexShrink: 0 }}>🏢</span> <span style={{ fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, flex: 1 }}>{emp.team}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: winWidth < 480 ? '12px' : '14px', color: 'var(--text-muted)' }}>
                    <span style={{ fontSize: winWidth < 480 ? '12px' : '16px', flexShrink: 0 }}>📧</span> <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{emp.email}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: winWidth < 480 ? '11px' : '14px', color: 'var(--text-muted)' }}>
                    <span style={{ fontSize: winWidth < 480 ? '12px' : '16px', flexShrink: 0 }}>🆔</span> <span>{emp.id}</span>
                  </div>
                </div>

                {/* HR Read-Only Access Status for Resigned Employees */}
                {activeTab === 'resigned' && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      marginTop: '14px',
                      paddingTop: '12px',
                      borderTop: '1px solid #f1f5f9',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '8px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{
                        display: 'inline-block',
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: isAccessBlocked ? '#ef4444' : '#10b981'
                      }} />
                      <span style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        color: isAccessBlocked ? '#dc2626' : '#059669'
                      }}>
                        {isAccessBlocked ? 'Access Blocked' : 'Access Active'}
                      </span>
                    </div>
                  </div>
                )}

                {isSelected && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      marginTop: winWidth < 480 ? '16px' : '24px',
                      paddingTop: winWidth < 480 ? '16px' : '20px',
                      borderTop: '1.5px dashed #cbd5e1',
                      animation: 'fadeIn 0.2s ease-in-out'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                      <span style={{ fontSize: winWidth < 480 ? '12px' : '13px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Basic Information
                      </span>
                      {isLoading && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b', fontSize: '12px' }}>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Loading...</span>
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: winWidth < 480 ? '1fr' : 'repeat(2, 1fr)', gap: '12px', background: '#f8fafc', padding: winWidth < 480 ? '12px' : '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      <div style={{ gridColumn: winWidth < 480 ? 'span 1' : 'span 2' }}>
                        <span style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Employee Name</span>
                        <span style={{ fontSize: '14px', fontWeight: '800', color: '#1e293b' }}>{details.name || emp.name || '-'}</span>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Gender</span>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>{details.gender || '-'}</span>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Age</span>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>{details.age || '-'}</span>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Blood Group</span>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>{details.bloodGroup || '-'}</span>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Emergency Contact Number</span>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>{details.emergencyContact || '-'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          </div>
          )}
        </section>
      </main>

      <AppFooter />

      <style>{`
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-10px); }
        }
      `}</style>
    </div>
  );
}
