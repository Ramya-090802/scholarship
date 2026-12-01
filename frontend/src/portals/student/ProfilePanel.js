import React, { useState, useEffect, useRef } from 'react';
import api from '../../api';
import {
  INDIAN_STATES_AND_UTS,
  VALID_GENDERS,
  VALID_CATEGORIES,
  VALID_LEVELS,
  VALID_YEARS,
} from '../../constants/profileOptions';
import './ProfilePanel.css';

function formatIndianCurrency(value) {
  if (value === '' || value === null || value === undefined) return '';
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  const num = parseInt(digits, 10);
  return num.toLocaleString('en-IN');
}

function calculateAgeClient(dobString) {
  if (!dobString) return null;
  const birth = new Date(dobString);
  if (isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
}

export default function ProfilePanel({ initialTab = 'personal', onProfileUpdate, onNavToDocuments }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [globalError, setGlobalError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [reverifyWarning, setReverifyWarning] = useState(null);

  // Profile metadata
  const [completion, setCompletion] = useState(0);
  const [breakdown, setBreakdown] = useState({});
  const [missingItems, setMissingItems] = useState([]);

  // Account identity (read-only)
  const [accountUser, setAccountUser] = useState({ name: '', email: '' });

  // Personal section form state
  const [personalForm, setPersonalForm] = useState({
    dateOfBirth: '',
    age: null,
    gender: 'prefer_not_to_say',
    category: 'General',
    state: '',
    district: '',
    pincode: '',
    address: '',
    mobile: '',
    disability: false,
    interestsText: '',
  });

  // Academic section form state
  const [academicForm, setAcademicForm] = useState({
    level: 'undergraduate',
    course: '',
    institution: '',
    currentYear: '1',
    marks: '',
    cgpa: '',
    marks10: '',
    marks12: '',
    previousQualification: '',
    previousPercentage: '',
    entranceExam: '',
  });

  // Financial section form state
  const [financialForm, setFinancialForm] = useState({
    income: '',
    incomeCertificateAvailable: false,
    guardianOccupation: '',
    familyMembers: '',
  });

  // Track initial values to detect changed fields
  const initialPersonalRef = useRef(null);
  const initialAcademicRef = useRef(null);
  const initialFinancialRef = useRef(null);
  const [isDirty, setIsDirty] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const todayStr = new Date().toISOString().split('T')[0];

  // ─── 1. Load Profile on Mount ─────────────────────────────────────────────
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setGlobalError(null);

    Promise.all([
      api.student.profile.get().catch(() => api.profile.get().catch(() => null)),
      api.auth.me().catch(() => null),
    ])
      .then(([profData, meData]) => {
        if (!isMounted) return;

        // Account user
        if (meData?.user) {
          setAccountUser({
            name: meData.user.name || '',
            email: meData.user.email || '',
          });
        } else {
          try {
            const u = JSON.parse(localStorage.getItem('user') || '{}');
            setAccountUser({ name: u.name || '', email: u.email || '' });
          } catch {
            // fallback
          }
        }

        // Profile data
        if (profData) {
          const comp = profData.completion ?? profData.completionPercentage ?? 0;
          setCompletion(comp);
          setBreakdown(profData.breakdown || profData.sections || {});
          setMissingItems(profData.missing || []);

          // Personal section
          const p = profData.personal || profData.profile || {};
          let dobFormatted = '';
          if (p.dateOfBirth) {
            try {
              dobFormatted = new Date(p.dateOfBirth).toISOString().split('T')[0];
            } catch {
              dobFormatted = String(p.dateOfBirth).slice(0, 10);
            }
          }
          const loadedAge = p.age !== undefined && p.age !== null ? p.age : calculateAgeClient(dobFormatted);

          const loadedPersonal = {
            dateOfBirth: dobFormatted,
            age: loadedAge,
            gender: p.gender || 'prefer_not_to_say',
            category: p.category || 'General',
            state: p.state || '',
            district: p.district || '',
            pincode: p.pincode || '',
            address: p.address || '',
            mobile: p.mobile || '',
            disability: Boolean(p.disability),
            interestsText: Array.isArray(p.interests)
              ? p.interests.join(', ')
              : typeof p.interests === 'string'
              ? p.interests
              : '',
          };

          setPersonalForm(loadedPersonal);
          initialPersonalRef.current = { ...loadedPersonal };

          // Academic section - fallback to profData.academic OR profData.profile
          const a = profData.academic || profData.profile || {};
          const loadedAcademic = {
            level: a.level || a.educationLevel || 'undergraduate',
            course: a.course || '',
            institution: a.institution || '',
            currentYear:
              a.currentYear !== undefined && a.currentYear !== null
                ? String(a.currentYear)
                : a.yearOfStudy !== undefined && a.yearOfStudy !== null
                ? String(a.yearOfStudy)
                : '1',
            marks:
              a.marks !== undefined && a.marks !== null
                ? String(a.marks)
                : a.marksPercentage !== undefined && a.marksPercentage !== null
                ? String(a.marksPercentage)
                : '',
            cgpa: a.cgpa !== undefined && a.cgpa !== null ? String(a.cgpa) : '',
            marks10: a.marks10 !== undefined && a.marks10 !== null ? String(a.marks10) : '',
            marks12: a.marks12 !== undefined && a.marks12 !== null ? String(a.marks12) : '',
            previousQualification: a.previousQualification || '',
            previousPercentage:
              a.previousPercentage !== undefined && a.previousPercentage !== null
                ? String(a.previousPercentage)
                : '',
            entranceExam: a.entranceExam || '',
          };

          setAcademicForm(loadedAcademic);
          initialAcademicRef.current = { ...loadedAcademic };

          // Financial section - fallback to profData.financial OR profData.profile
          const f = profData.financial || profData.profile || {};
          const loadedFinancial = {
            income:
              f.income !== undefined && f.income !== null
                ? String(f.income)
                : f.annualFamilyIncome !== undefined && f.annualFamilyIncome !== null
                ? String(f.annualFamilyIncome)
                : '',
            incomeCertificateAvailable: Boolean(f.incomeCertificateAvailable),
            guardianOccupation: f.guardianOccupation || '',
            familyMembers:
              f.familyMembers !== undefined && f.familyMembers !== null ? String(f.familyMembers) : '',
          };

          setFinancialForm(loadedFinancial);
          initialFinancialRef.current = { ...loadedFinancial };
        }
      })
      .catch((err) => {
        console.error('Failed to load profile:', err);
        if (isMounted) setGlobalError('Failed to load profile. Please refresh or retry.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // ─── 2. Handle Field Changes & Dirty Checking ──────────────────────────────
  function handlePersonalChange(field, value) {
    setPersonalForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'dateOfBirth') {
        next.age = calculateAgeClient(value);
      }
      if (initialPersonalRef.current) {
        const dirty = Object.keys(next).some(
          (k) => k !== 'age' && next[k] !== initialPersonalRef.current[k]
        );
        setIsDirty(dirty);
      }
      return next;
    });

    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  }

  function handleAcademicChange(field, value) {
    setAcademicForm((prev) => {
      const next = { ...prev, [field]: value };
      if (initialAcademicRef.current) {
        const dirty = Object.keys(next).some(
          (k) => next[k] !== initialAcademicRef.current[k]
        );
        setIsDirty(dirty);
      }
      return next;
    });

    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  }

  function handleFinancialChange(field, value) {
    setFinancialForm((prev) => {
      let nextVal = value;
      if (field === 'income') {
        nextVal = String(value).replace(/\D/g, '');
      }
      const next = { ...prev, [field]: nextVal };
      if (initialFinancialRef.current) {
        const dirty = Object.keys(next).some(
          (k) => next[k] !== initialFinancialRef.current[k]
        );
        setIsDirty(dirty);
      }
      return next;
    });

    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  }

  // ─── 3. Client Validation ──────────────────────────────────────────────────
  function validatePersonalForm() {
    const errors = {};

    if (!personalForm.dateOfBirth) {
      errors.dateOfBirth = 'Date of birth is required.';
    } else if (personalForm.dateOfBirth > todayStr) {
      errors.dateOfBirth = 'Date of birth cannot be in the future.';
    }

    if (!personalForm.gender) {
      errors.gender = 'Please select your gender.';
    }

    if (!personalForm.category) {
      errors.category = 'Please select your social category.';
    }

    if (!personalForm.state) {
      errors.state = 'Please select your home state or UT.';
    }

    if (personalForm.mobile && personalForm.mobile.trim() !== '') {
      const cleanMobile = personalForm.mobile.trim();
      if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
        errors.mobile = 'Mobile number must be a valid 10-digit Indian number starting with 6-9.';
      }
    }

    if (personalForm.pincode && personalForm.pincode.trim() !== '') {
      const cleanPin = personalForm.pincode.trim();
      if (!/^\d{6}$/.test(cleanPin)) {
        errors.pincode = 'Pincode must be exactly 6 digits.';
      }
    }

    return errors;
  }

  // ─── 4. Save Personal Section ──────────────────────────────────────────────
  async function handleSavePersonal(e) {
    if (e) e.preventDefault();
    setSuccessMsg(null);
    setGlobalError(null);
    setReverifyWarning(null);

    // Run client validation
    const errors = validatePersonalForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setGlobalError('Please resolve the errors highlighted below.');
      return;
    }

    const payload = {
      dateOfBirth: personalForm.dateOfBirth || null,
      gender: personalForm.gender,
      category: personalForm.category,
      state: personalForm.state,
      district: personalForm.district || null,
      pincode: personalForm.pincode || null,
      address: personalForm.address || null,
      mobile: personalForm.mobile || null,
      disability: personalForm.disability,
      interests: personalForm.interestsText
        ? personalForm.interestsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    };

    setSaving(true);
    try {
      const res = await api.student.profile.updateSection('personal', payload);

      if (res.ok) {
        setSuccessMsg(res.message || 'Personal details saved successfully!');
        setIsDirty(false);

        // Update completion metrics
        if (res.completion !== undefined) setCompletion(res.completion);
        if (res.breakdown) setBreakdown(res.breakdown);
        if (res.missing) setMissingItems(res.missing);

        // If age was computed on server, update it
        const newAge = res.calculatedAge ?? res.personal?.age ?? calculateAgeClient(personalForm.dateOfBirth);
        setPersonalForm((prev) => ({ ...prev, age: newAge }));

        // Update snapshot
        initialPersonalRef.current = {
          ...personalForm,
          age: newAge,
        };

        // Notify parent dashboard of updated profile metrics
        if (onProfileUpdate) {
          onProfileUpdate(res);
        }
      } else {
        setGlobalError(res.error || 'Failed to save personal details.');
      }
    } catch (err) {
      console.error('Error saving personal profile:', err);
      const serverMsg = err.data?.error || err.data?.message || err.message || 'Failed to save changes.';
      setGlobalError(serverMsg);

      // Map Zod issues to fields if returned by server
      if (Array.isArray(err.data?.issues)) {
        const issueMap = {};
        err.data.issues.forEach((iss) => {
          const pathKey = iss.path ? iss.path[0] : null;
          if (pathKey) issueMap[pathKey] = iss.message;
        });
        setFieldErrors(issueMap);
      }
    } finally {
      setSaving(false);
    }
  }

  // ─── 4b. Save Academic Section ─────────────────────────────────────────────
  function validateAcademicForm() {
    const errors = {};

    if (!academicForm.level) {
      errors.level = 'Please select your course level.';
    }

    if (!academicForm.course || academicForm.course.trim().length < 2) {
      errors.course = 'Course name must be at least 2 characters.';
    }

    if (!academicForm.institution || academicForm.institution.trim().length < 2) {
      errors.institution = 'Institution name must be at least 2 characters.';
    }

    if (academicForm.marks === '' || academicForm.marks === null || academicForm.marks === undefined) {
      errors.marks = 'Current marks percentage is required.';
    } else {
      const m = parseFloat(academicForm.marks);
      if (isNaN(m) || m < 0 || m > 100) {
        errors.marks = 'Marks percentage must be between 0 and 100.';
      }
    }

    if (academicForm.cgpa && String(academicForm.cgpa).trim() !== '') {
      const c = parseFloat(academicForm.cgpa);
      if (isNaN(c) || c < 0 || c > 10) {
        errors.cgpa = 'CGPA must be between 0 and 10.';
      }
    }

    if (academicForm.marks10 && String(academicForm.marks10).trim() !== '') {
      const m10 = parseFloat(academicForm.marks10);
      if (isNaN(m10) || m10 < 0 || m10 > 100) {
        errors.marks10 = 'Class 10th marks must be between 0 and 100.';
      }
    }

    if (academicForm.marks12 && String(academicForm.marks12).trim() !== '') {
      const m12 = parseFloat(academicForm.marks12);
      if (isNaN(m12) || m12 < 0 || m12 > 100) {
        errors.marks12 = 'Class 12th marks must be between 0 and 100.';
      }
    }

    if (academicForm.previousPercentage && String(academicForm.previousPercentage).trim() !== '') {
      const pp = parseFloat(academicForm.previousPercentage);
      if (isNaN(pp) || pp < 0 || pp > 100) {
        errors.previousPercentage = 'Previous percentage must be between 0 and 100.';
      }
    }

    return errors;
  }

  async function handleSaveAcademic(e) {
    if (e) e.preventDefault();
    setSuccessMsg(null);
    setGlobalError(null);
    setReverifyWarning(null);

    const errors = validateAcademicForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setGlobalError('Please resolve the errors highlighted below.');
      return;
    }

    const yr = academicForm.currentYear === 'final' ? 4 : parseInt(academicForm.currentYear, 10);
    const m = parseFloat(academicForm.marks);
    const rawC = String(academicForm.cgpa || '').trim();
    const c = rawC === '' ? null : parseFloat(rawC);
    const rawM10 = String(academicForm.marks10 || '').trim();
    const m10 = rawM10 === '' ? null : parseFloat(rawM10);
    const rawM12 = String(academicForm.marks12 || '').trim();
    const m12 = rawM12 === '' ? null : parseFloat(rawM12);
    const rawPp = String(academicForm.previousPercentage || '').trim();
    const pp = rawPp === '' ? null : parseFloat(rawPp);

    const payload = {
      level: academicForm.level,
      course: academicForm.course.trim(),
      institution: academicForm.institution.trim(),
      currentYear: !isNaN(yr) ? yr : 1,
      marks: !isNaN(m) ? m : null,
      cgpa: c !== null && !isNaN(c) ? c : null,
      marks10: m10 !== null && !isNaN(m10) ? m10 : null,
      marks12: m12 !== null && !isNaN(m12) ? m12 : null,
      previousQualification: academicForm.previousQualification.trim() || null,
      previousPercentage: pp !== null && !isNaN(pp) ? pp : null,
      entranceExam: academicForm.entranceExam.trim() || null,
    };

    setSaving(true);
    try {
      const res = await api.student.profile.updateSection('academic', payload);

      if (res.ok) {
        setSuccessMsg(res.message || 'Academic details saved successfully!');
        setIsDirty(false);

        if (res.completion !== undefined) setCompletion(res.completion);
        if (res.breakdown) setBreakdown(res.breakdown);
        if (res.missing) setMissingItems(res.missing);

        initialAcademicRef.current = { ...academicForm };

        if (onProfileUpdate) {
          onProfileUpdate(res);
        }
      } else {
        setGlobalError(res.error || 'Failed to save academic details.');
      }
    } catch (err) {
      console.error('Error saving academic profile:', err);
      const serverMsg = err.data?.error || err.data?.message || err.message || 'Failed to save changes.';
      setGlobalError(serverMsg);

      if (Array.isArray(err.data?.issues)) {
        const issueMap = {};
        err.data.issues.forEach((iss) => {
          const pathKey = iss.path ? iss.path[0] : null;
          if (pathKey) issueMap[pathKey] = iss.message;
        });
        setFieldErrors(issueMap);
      }
    } finally {
      setSaving(false);
    }
  }

  // ─── 4c. Save Financial Section ────────────────────────────────────────────
  function validateFinancialForm() {
    const errors = {};

    if (financialForm.income === '' || financialForm.income === null || financialForm.income === undefined) {
      errors.income = 'Annual family income is required for scholarship eligibility.';
    } else {
      const inc = parseInt(financialForm.income, 10);
      if (isNaN(inc) || inc < 0) {
        errors.income = 'Annual family income cannot be negative.';
      }
    }

    if (financialForm.familyMembers && String(financialForm.familyMembers).trim() !== '') {
      const fm = parseInt(financialForm.familyMembers, 10);
      if (isNaN(fm) || fm < 1 || fm > 30) {
        errors.familyMembers = 'Family members count must be an integer between 1 and 30.';
      }
    }

    if (financialForm.guardianOccupation && financialForm.guardianOccupation.length > 150) {
      errors.guardianOccupation = 'Guardian occupation cannot exceed 150 characters.';
    }

    return errors;
  }

  async function handleSaveFinancial(e) {
    if (e) e.preventDefault();
    setSuccessMsg(null);
    setGlobalError(null);
    setReverifyWarning(null);

    const errors = validateFinancialForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setGlobalError('Please resolve the errors highlighted below.');
      return;
    }

    const inc = parseInt(financialForm.income, 10);
    const rawFm = String(financialForm.familyMembers || '').trim();
    const fm = rawFm === '' ? null : parseInt(rawFm, 10);

    const payload = {
      income: !isNaN(inc) ? inc : null,
      incomeCertificateAvailable: Boolean(financialForm.incomeCertificateAvailable),
      guardianOccupation: financialForm.guardianOccupation.trim() || null,
      familyMembers: fm !== null && !isNaN(fm) ? fm : null,
    };

    setSaving(true);
    try {
      const res = await api.student.profile.updateSection('financial', payload);

      if (res.ok) {
        setSuccessMsg(res.message || 'Financial details saved successfully!');
        setIsDirty(false);

        if (res.completion !== undefined) setCompletion(res.completion);
        if (res.breakdown) setBreakdown(res.breakdown);
        if (res.missing) setMissingItems(res.missing);

        initialFinancialRef.current = { ...financialForm };

        if (onProfileUpdate) {
          onProfileUpdate(res);
        }
      } else {
        setGlobalError(res.error || 'Failed to save financial details.');
      }
    } catch (err) {
      console.error('Error saving financial profile:', err);
      const serverMsg = err.data?.error || err.data?.message || err.message || 'Failed to save changes.';
      setGlobalError(serverMsg);

      if (Array.isArray(err.data?.issues)) {
        const issueMap = {};
        err.data.issues.forEach((iss) => {
          const pathKey = iss.path ? iss.path[0] : null;
          if (pathKey) issueMap[pathKey] = iss.message;
        });
        setFieldErrors(issueMap);
      }
    } finally {
      setSaving(false);
    }
  }

  // ─── 5. Tab Navigation Guard ───────────────────────────────────────────────
  function handleTabClick(targetTab) {
    if (targetTab === activeTab) return;
    if (isDirty) {
      const currentTabName =
        activeTab === 'personal'
          ? 'Personal'
          : activeTab === 'academic'
          ? 'Academic'
          : 'Financial';
      const proceed = window.confirm(
        `You have unsaved changes in the ${currentTabName} tab. Discard changes and switch tabs?`
      );
      if (!proceed) return;

      // Revert current tab to initial values
      if (activeTab === 'personal' && initialPersonalRef.current) {
        setPersonalForm({ ...initialPersonalRef.current });
      } else if (activeTab === 'academic' && initialAcademicRef.current) {
        setAcademicForm({ ...initialAcademicRef.current });
      } else if (activeTab === 'financial' && initialFinancialRef.current) {
        setFinancialForm({ ...initialFinancialRef.current });
      }
      setIsDirty(false);
      setFieldErrors({});
      setGlobalError(null);
      setSuccessMsg(null);
    }
    setActiveTab(targetTab);
  }

  function handleMissingChipClick(item) {
    if (item.type === 'document') {
      if (onNavToDocuments) onNavToDocuments();
      return;
    }
    const page = item.page || '';
    const key = item.key || '';
    if (
      page.includes('academic') ||
      ['level', 'course', 'institution', 'currentYear', 'marks', 'marks10', 'marks12', 'cgpa', 'previousQualification', 'previousPercentage', 'entranceExam'].includes(key)
    ) {
      handleTabClick('academic');
    } else if (
      page.includes('financial') ||
      ['income', 'incomeCertificateAvailable', 'guardianOccupation', 'familyMembers'].includes(key)
    ) {
      handleTabClick('financial');
    } else {
      handleTabClick('personal');
    }
  }

  // ─── Skeletons ─────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="panel profile-panel" aria-busy="true" aria-label="Loading profile">
        <div className="profile-summary-card" style={{ opacity: 0.7 }}>
          <div style={{ height: '24px', width: '220px', background: '#e2e8f0', borderRadius: '4px' }} />
          <div style={{ height: '12px', width: '100%', background: '#e2e8f0', borderRadius: '6px' }} />
        </div>
        <div className="profile-form-card" style={{ opacity: 0.7 }}>
          <div style={{ height: '24px', width: '180px', background: '#e2e8f0', borderRadius: '4px', marginBottom: '16px' }} />
          <div className="profile-grid">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="form-group">
                <div style={{ height: '16px', width: '120px', background: '#e2e8f0', borderRadius: '4px' }} />
                <div style={{ height: '42px', width: '100%', background: '#f1f5f9', borderRadius: '8px' }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="panel profile-panel">
      {/* ─── Top Completion & Missing Summary ─── */}
      <div className="profile-summary-card">
        <div className="profile-summary-top">
          <div>
            <h2 className="profile-summary-title">Profile Completion</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--color-muted)', fontSize: '0.88rem' }}>
              Complete all sections to unlock 100% scholarship eligibility matching.
            </p>
          </div>
          <div className="profile-completion-badge">{completion}%</div>
        </div>

        {/* Progress bar */}
        <div className="progress-bar" style={{ height: '10px' }}>
          <div
            className="progress-fill"
            style={{
              width: `${completion}%`,
              backgroundColor: completion === 100 ? 'var(--color-green)' : 'var(--color-brand)',
            }}
          />
        </div>

        {/* Breakdown Row */}
        <div className="profile-breakdown-row">
          <span className={`breakdown-pill ${(breakdown?.personal?.done || 0) >= (breakdown?.personal?.total || 10) ? 'completed' : ''}`}>
            Personal: {breakdown?.personal?.done ?? 0} / {breakdown?.personal?.total || 10}
          </span>
          <span className={`breakdown-pill ${(breakdown?.academic?.done || 0) >= (breakdown?.academic?.total || 8) ? 'completed' : ''}`}>
            Academic: {breakdown?.academic?.done ?? 0} / {breakdown?.academic?.total || 8}
          </span>
          <span className={`breakdown-pill ${(breakdown?.financial?.done || 0) >= (breakdown?.financial?.total || 4) ? 'completed' : ''}`}>
            Financial: {breakdown?.financial?.done ?? 0} / {breakdown?.financial?.total || 4}
          </span>
          <span className={`breakdown-pill ${(breakdown?.documents?.done || 0) >= (breakdown?.documents?.total || 4) ? 'completed' : ''}`}>
            Documents: {breakdown?.documents?.done ?? 0} / {breakdown?.documents?.total || 4}
          </span>
        </div>

        {/* Missing items list */}
        {missingItems.length > 0 && (
          <div className="profile-missing-box">
            <h4 className="profile-missing-heading">
              {missingItems.length} required item{missingItems.length > 1 ? 's' : ''} left to complete:
            </h4>
            <div className="chip-row">
              {missingItems.map((item, idx) => {
                const label = typeof item === 'string' ? item : item.label || item.key;
                const isDoc = item.type === 'document';
                return (
                  <span
                    key={item.key || idx}
                    className="chip"
                    style={{
                      cursor: 'pointer',
                      background: isDoc ? '#fef3c7' : '#f1f5f9',
                      color: isDoc ? '#92400e' : '#334155',
                      borderColor: isDoc ? '#fde68a' : '#cbd5e1',
                    }}
                    onClick={() => handleMissingChipClick(item)}
                    title={isDoc ? 'Click to open Documents' : `Click to edit ${label}`}
                  >
                    {isDoc ? '📄 ' : '✏️ '}
                    {label}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ─── Tabs Navigation ─── */}
      <div className="profile-tab-container" role="tablist" aria-label="Profile Sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'personal'}
          className={`profile-tab-item ${activeTab === 'personal' ? 'active' : ''}`}
          onClick={() => handleTabClick('personal')}
        >
          <span>👤 Personal Information</span>
          <span className="profile-tab-badge">
            {breakdown?.personal?.done ?? 0}/{breakdown?.personal?.total || 10}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'academic'}
          className={`profile-tab-item ${activeTab === 'academic' ? 'active' : ''}`}
          onClick={() => handleTabClick('academic')}
        >
          <span>🎓 Academic Details</span>
          <span className="profile-tab-badge">
            {breakdown?.academic?.done ?? 0}/{breakdown?.academic?.total || 8}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'financial'}
          className={`profile-tab-item ${activeTab === 'financial' ? 'active' : ''}`}
          onClick={() => handleTabClick('financial')}
        >
          <span>💰 Financial Details</span>
          <span className="profile-tab-badge">
            {breakdown?.financial?.done ?? 0}/{breakdown?.financial?.total || 4}
          </span>
        </button>
      </div>

      {/* ─── Tab Content: 1. Personal Information ─── */}
      {activeTab === 'personal' && (
        <form onSubmit={handleSavePersonal} className="profile-form-card" noValidate>
          <div className="profile-form-intro">
            <h3 className="profile-form-title">Personal Information</h3>
            <p className="profile-form-desc">
              Your legal identity, home state, and social category used for primary eligibility checks.
            </p>
          </div>

          {/* Important Notice */}
          <div className="profile-banner profile-banner-info">
            <span className="profile-banner-icon">ℹ️</span>
            <div>
              <strong>Important Notice:</strong> Eligibility is checked using the values you save.
              Please enter accurate information. Supporting documents are verified by verifiers later.
            </div>
          </div>

          {/* Re-verification Warning */}
          {reverifyWarning && (
            <div className="profile-banner profile-banner-warning">
              <span className="profile-banner-icon">⚠️</span>
              <div>{reverifyWarning}</div>
            </div>
          )}

          {/* Global Server Error */}
          {globalError && (
            <div className="profile-banner profile-banner-error" role="alert" aria-live="assertive">
              <span className="profile-banner-icon">❌</span>
              <div>{globalError}</div>
            </div>
          )}

          {/* Success Message */}
          {successMsg && (
            <div className="profile-banner profile-banner-success" role="status" aria-live="polite">
              <span className="profile-banner-icon">✓</span>
              <div>{successMsg}</div>
            </div>
          )}

          <div className="profile-grid">
            {/* 1. Full Name (Read-only from account) */}
            <div className="form-group">
              <label className="form-label" htmlFor="fullName">
                Full Name
              </label>
              <input
                id="fullName"
                type="text"
                readOnly
                disabled
                className="profile-input read-only"
                value={accountUser.name}
              />
              <span className="form-hint">From your verified account. Cannot be edited here.</span>
            </div>

            {/* 2. Email Address (Read-only from account) */}
            <div className="form-group">
              <label className="form-label" htmlFor="accountEmail">
                Email Address
              </label>
              <input
                id="accountEmail"
                type="email"
                readOnly
                disabled
                className="profile-input read-only"
                value={accountUser.email}
              />
              <span className="form-hint">From your login account.</span>
            </div>

            {/* 3. Date of Birth */}
            <div className="form-group">
              <label className="form-label" htmlFor="dateOfBirth">
                Date of Birth <span className="req-mark">*</span>
              </label>
              <input
                id="dateOfBirth"
                type="date"
                max={todayStr}
                className={`profile-input ${fieldErrors.dateOfBirth ? 'has-error' : ''}`}
                value={personalForm.dateOfBirth}
                onChange={(e) => handlePersonalChange('dateOfBirth', e.target.value)}
                required
              />
              {fieldErrors.dateOfBirth ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.dateOfBirth}
                </span>
              ) : (
                <span className="form-hint">Must not be in the future (YYYY-MM-DD).</span>
              )}
            </div>

            {/* 4. Age (Read-only text derived on server) */}
            <div className="form-group">
              <label className="form-label" htmlFor="derivedAge">
                Age
              </label>
              <input
                id="derivedAge"
                type="text"
                readOnly
                disabled
                className="profile-input read-only"
                value={
                  personalForm.age !== null && personalForm.age !== undefined
                    ? `${personalForm.age} years`
                    : personalForm.dateOfBirth
                    ? `${calculateAgeClient(personalForm.dateOfBirth)} years`
                    : 'Provide Date of Birth'
                }
              />
              <span className="form-hint">Server-derived as of today (Asia/Kolkata). Cannot be typed.</span>
            </div>

            {/* 5. Gender */}
            <div className="form-group">
              <label className="form-label" htmlFor="gender">
                Gender <span className="req-mark">*</span>
              </label>
              <select
                id="gender"
                className={`profile-select ${fieldErrors.gender ? 'has-error' : ''}`}
                value={personalForm.gender}
                onChange={(e) => handlePersonalChange('gender', e.target.value)}
                required
              >
                {VALID_GENDERS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
              {fieldErrors.gender && (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.gender}
                </span>
              )}
            </div>

            {/* 6. Social Category */}
            <div className="form-group">
              <label className="form-label" htmlFor="category">
                Category <span className="req-mark">*</span>
              </label>
              <select
                id="category"
                className={`profile-select ${fieldErrors.category ? 'has-error' : ''}`}
                value={personalForm.category}
                onChange={(e) => handlePersonalChange('category', e.target.value)}
                required
              >
                {VALID_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              {fieldErrors.category ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.category}
                </span>
              ) : (
                <span className="form-hint">
                  {['SC', 'ST', 'OBC'].includes(personalForm.category)
                    ? 'A Caste Certificate will be required to verify affirmative action criteria.'
                    : 'Select your general or affirmative action category.'}
                </span>
              )}
            </div>

            {/* 7. Person with Disability (PwD) */}
            <div className="form-group">
              <label className="form-label">
                Person with Disability (PwD)
              </label>
              <div className="toggle-btn-group" role="group" aria-label="Person with Disability toggle">
                <button
                  type="button"
                  className={`toggle-pill ${personalForm.disability ? 'active' : ''}`}
                  onClick={() => handlePersonalChange('disability', true)}
                >
                  Yes
                </button>
                <button
                  type="button"
                  className={`toggle-pill ${!personalForm.disability ? 'active' : ''}`}
                  onClick={() => handlePersonalChange('disability', false)}
                >
                  No
                </button>
              </div>
              <span className="form-hint">
                Select 'Yes' if you qualify for PwD-specific scholarship schemes.
              </span>
            </div>

            {/* 8. Mobile Number (India) */}
            <div className="form-group">
              <label className="form-label" htmlFor="mobile">
                Mobile Number (India)
              </label>
              <input
                id="mobile"
                type="tel"
                maxLength="10"
                placeholder="e.g. 9876543210"
                className={`profile-input ${fieldErrors.mobile ? 'has-error' : ''}`}
                value={personalForm.mobile}
                onChange={(e) => handlePersonalChange('mobile', e.target.value)}
              />
              {fieldErrors.mobile ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.mobile}
                </span>
              ) : (
                <span className="form-hint">10 digits, starting with 6, 7, 8, or 9 (optional).</span>
              )}
            </div>

            {/* 9. Home State / UT */}
            <div className="form-group">
              <label className="form-label" htmlFor="state">
                Home State / Union Territory <span className="req-mark">*</span>
              </label>
              <select
                id="state"
                className={`profile-select ${fieldErrors.state ? 'has-error' : ''}`}
                value={personalForm.state}
                onChange={(e) => handlePersonalChange('state', e.target.value)}
                required
              >
                <option value="">Select your state...</option>
                {INDIAN_STATES_AND_UTS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              {fieldErrors.state ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.state}
                </span>
              ) : (
                <span className="form-hint">Required for state-specific domicile grants.</span>
              )}
            </div>

            {/* 10. District */}
            <div className="form-group">
              <label className="form-label" htmlFor="district">
                District
              </label>
              <input
                id="district"
                type="text"
                placeholder="e.g. Pune"
                className="profile-input"
                value={personalForm.district}
                onChange={(e) => handlePersonalChange('district', e.target.value)}
              />
            </div>

            {/* 11. Pincode */}
            <div className="form-group">
              <label className="form-label" htmlFor="pincode">
                Pincode
              </label>
              <input
                id="pincode"
                type="text"
                maxLength="6"
                placeholder="e.g. 411005"
                className={`profile-input ${fieldErrors.pincode ? 'has-error' : ''}`}
                value={personalForm.pincode}
                onChange={(e) => handlePersonalChange('pincode', e.target.value)}
              />
              {fieldErrors.pincode ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.pincode}
                </span>
              ) : (
                <span className="form-hint">Exactly 6 digits postal code.</span>
              )}
            </div>

            {/* 12. Residential Address (Full width) */}
            <div className="form-group col-span-2">
              <label className="form-label" htmlFor="address">
                Residential Address
              </label>
              <textarea
                id="address"
                rows="3"
                placeholder="Enter your house number, street, locality..."
                className="profile-textarea"
                value={personalForm.address}
                onChange={(e) => handlePersonalChange('address', e.target.value)}
              />
            </div>

            {/* 13. Areas of Interest */}
            <div className="form-group col-span-2">
              <label className="form-label" htmlFor="interests">
                Areas of Interest / Subjects
              </label>
              <input
                id="interests"
                type="text"
                placeholder="e.g. engineering, computer science, robotics, renewable energy"
                className="profile-input"
                value={personalForm.interestsText}
                onChange={(e) => handlePersonalChange('interestsText', e.target.value)}
              />
              <span className="form-hint">
                Short comma-separated keywords. This only helps sort and highlight matching scholarships
                (never shown as an eligibility percentage).
              </span>
            </div>
          </div>

          {/* Actions Bar */}
          <div className="profile-actions-bar">
            <div>
              {isDirty && (
                <span className="unsaved-indicator" role="status">
                  ● You have unsaved changes
                </span>
              )}
            </div>
            <button
              type="submit"
              className="btn btn-primary save-btn"
              disabled={saving}
              aria-busy={saving}
            >
              {saving ? (
                <>
                  <span className="spin-inline" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Personal Details</span>
              )}
            </button>
          </div>
        </form>
      )}

      {/* ─── Tab Content: 2. Academic Details ─── */}
      {activeTab === 'academic' && (
        <form onSubmit={handleSaveAcademic} className="profile-form-card" noValidate>
          <div className="profile-form-intro">
            <h3 className="profile-form-title">Academic Details</h3>
            <p className="profile-form-desc">
              Your current educational enrollment, institution details, academic performance, and previous qualifications.
            </p>
          </div>

          {/* Important Notice near marks */}
          <div className="profile-banner profile-banner-info">
            <span className="profile-banner-icon">ℹ️</span>
            <div>
              <strong>Important Notice:</strong> Eligibility is checked using the values you save.
              Please enter accurate information. Academic marksheets are verified by verifiers later.
            </div>
          </div>

          {/* Re-verification Warning */}
          {reverifyWarning && (
            <div className="profile-banner profile-banner-warning">
              <span className="profile-banner-icon">⚠️</span>
              <div>{reverifyWarning}</div>
            </div>
          )}

          {/* Global Server Error */}
          {globalError && (
            <div className="profile-banner profile-banner-error" role="alert" aria-live="assertive">
              <span className="profile-banner-icon">❌</span>
              <div>{globalError}</div>
            </div>
          )}

          {/* Success Message */}
          {successMsg && (
            <div className="profile-banner profile-banner-success" role="status" aria-live="polite">
              <span className="profile-banner-icon">✓</span>
              <div>{successMsg}</div>
            </div>
          )}

          <div className="profile-grid">
            {/* 1. Level of Study */}
            <div className="form-group">
              <label className="form-label" htmlFor="acad-level">
                Current Level of Study <span className="req-mark">*</span>
              </label>
              <select
                id="acad-level"
                className={`profile-select ${fieldErrors.level ? 'has-error' : ''}`}
                value={academicForm.level}
                onChange={(e) => handleAcademicChange('level', e.target.value)}
                required
              >
                {VALID_LEVELS.map((lvl) => (
                  <option key={lvl.value} value={lvl.value}>
                    {lvl.label}
                  </option>
                ))}
              </select>
              {fieldErrors.level ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.level}
                </span>
              ) : (
                <span className="form-hint">Select the degree level you are currently enrolled in.</span>
              )}
            </div>

            {/* 2. Current Year of Study */}
            <div className="form-group">
              <label className="form-label" htmlFor="acad-currentYear">
                Current Year of Study
              </label>
              <select
                id="acad-currentYear"
                className={`profile-select ${fieldErrors.currentYear ? 'has-error' : ''}`}
                value={academicForm.currentYear}
                onChange={(e) => handleAcademicChange('currentYear', e.target.value)}
              >
                {VALID_YEARS.map((yr) => (
                  <option key={yr.value} value={yr.value}>
                    {yr.label}
                  </option>
                ))}
              </select>
              {fieldErrors.currentYear ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.currentYear}
                </span>
              ) : (
                <span className="form-hint">Your current academic year (1 to 6 or Final year).</span>
              )}
            </div>

            {/* 3. Institution Name */}
            <div className="form-group col-span-2">
              <label className="form-label" htmlFor="acad-institution">
                Institution / University Name <span className="req-mark">*</span>
              </label>
              <input
                id="acad-institution"
                type="text"
                placeholder="e.g. Indian Institute of Technology Bombay / Delhi University"
                className={`profile-input ${fieldErrors.institution ? 'has-error' : ''}`}
                value={academicForm.institution}
                onChange={(e) => handleAcademicChange('institution', e.target.value)}
                required
              />
              {fieldErrors.institution ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.institution}
                </span>
              ) : (
                <span className="form-hint">Official college or university name as on your ID card.</span>
              )}
            </div>

            {/* 4. Course / Degree Name */}
            <div className="form-group col-span-2">
              <label className="form-label" htmlFor="acad-course">
                Course / Degree Name <span className="req-mark">*</span>
              </label>
              <input
                id="acad-course"
                type="text"
                placeholder="e.g. B.Tech Computer Science & Engineering"
                className={`profile-input ${fieldErrors.course ? 'has-error' : ''}`}
                value={academicForm.course}
                onChange={(e) => handleAcademicChange('course', e.target.value)}
                required
              />
              {fieldErrors.course ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.course}
                </span>
              ) : (
                <span className="form-hint">Your primary academic course or discipline.</span>
              )}
            </div>

            {/* 5. Academic Marks Percentage (Current) */}
            <div className="form-group">
              <label className="form-label" htmlFor="acad-marks">
                Current Academic Percentage (%) <span className="req-mark">*</span>
              </label>
              <input
                id="acad-marks"
                type="number"
                step="0.01"
                min="0"
                max="100"
                placeholder="e.g. 84.5"
                className={`profile-input ${fieldErrors.marks ? 'has-error' : ''}`}
                value={academicForm.marks}
                onChange={(e) => handleAcademicChange('marks', e.target.value)}
                required
              />
              {fieldErrors.marks ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.marks}
                </span>
              ) : (
                <span className="form-hint">Enter your percentage. Scholarship rules use percentage.</span>
              )}
            </div>

            {/* 6. CGPA (Optional) */}
            <div className="form-group">
              <label className="form-label" htmlFor="acad-cgpa">
                Cumulative GPA (CGPA)
              </label>
              <input
                id="acad-cgpa"
                type="number"
                step="0.01"
                min="0"
                max="10"
                placeholder="e.g. 8.8"
                className={`profile-input ${fieldErrors.cgpa ? 'has-error' : ''}`}
                value={academicForm.cgpa}
                onChange={(e) => handleAcademicChange('cgpa', e.target.value)}
              />
              {fieldErrors.cgpa ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.cgpa}
                </span>
              ) : (
                <span className="form-hint">Extra information. We do not convert CGPA to percentage.</span>
              )}
            </div>

            {/* 7. Class 10th Marks */}
            <div className="form-group">
              <label className="form-label" htmlFor="acad-marks10">
                Class 10th Marks (%)
              </label>
              <input
                id="acad-marks10"
                type="number"
                step="0.01"
                min="0"
                max="100"
                placeholder="e.g. 91.2"
                className={`profile-input ${fieldErrors.marks10 ? 'has-error' : ''}`}
                value={academicForm.marks10}
                onChange={(e) => handleAcademicChange('marks10', e.target.value)}
              />
              {fieldErrors.marks10 ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.marks10}
                </span>
              ) : (
                <span className="form-hint">Secondary school examination score percentage (0-100).</span>
              )}
            </div>

            {/* 8. Class 12th Marks */}
            <div className="form-group">
              <label className="form-label" htmlFor="acad-marks12">
                Class 12th Marks (%)
              </label>
              <input
                id="acad-marks12"
                type="number"
                step="0.01"
                min="0"
                max="100"
                placeholder="e.g. 88.6"
                className={`profile-input ${fieldErrors.marks12 ? 'has-error' : ''}`}
                value={academicForm.marks12}
                onChange={(e) => handleAcademicChange('marks12', e.target.value)}
              />
              {fieldErrors.marks12 ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.marks12}
                </span>
              ) : (
                <span className="form-hint">Higher secondary / standard XII percentage (0-100).</span>
              )}
            </div>

            {/* 9. Previous Qualification */}
            <div className="form-group">
              <label className="form-label" htmlFor="acad-previousQualification">
                Previous Qualification
              </label>
              <input
                id="acad-previousQualification"
                type="text"
                placeholder="e.g. Diploma in Mechanical Engineering / Class 12th PCM"
                className={`profile-input ${fieldErrors.previousQualification ? 'has-error' : ''}`}
                value={academicForm.previousQualification}
                onChange={(e) => handleAcademicChange('previousQualification', e.target.value)}
              />
              {fieldErrors.previousQualification ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.previousQualification}
                </span>
              ) : (
                <span className="form-hint">Prior degree or certificate completed before current program.</span>
              )}
            </div>

            {/* 10. Previous Percentage */}
            <div className="form-group">
              <label className="form-label" htmlFor="acad-previousPercentage">
                Previous Percentage (%)
              </label>
              <input
                id="acad-previousPercentage"
                type="number"
                step="0.01"
                min="0"
                max="100"
                placeholder="e.g. 82.0"
                className={`profile-input ${fieldErrors.previousPercentage ? 'has-error' : ''}`}
                value={academicForm.previousPercentage}
                onChange={(e) => handleAcademicChange('previousPercentage', e.target.value)}
              />
              {fieldErrors.previousPercentage ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.previousPercentage}
                </span>
              ) : (
                <span className="form-hint">Percentage obtained in your previous qualification (0-100).</span>
              )}
            </div>

            {/* 11. Entrance Exam Details */}
            <div className="form-group col-span-2">
              <label className="form-label" htmlFor="acad-entranceExam">
                Entrance exam details (if applicable)
              </label>
              <input
                id="acad-entranceExam"
                type="text"
                placeholder="e.g. JEE Main AIR 12450 / GATE Score 650 / NEET Rank 4520"
                className={`profile-input ${fieldErrors.entranceExam ? 'has-error' : ''}`}
                value={academicForm.entranceExam}
                onChange={(e) => handleAcademicChange('entranceExam', e.target.value)}
              />
              {fieldErrors.entranceExam ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.entranceExam}
                </span>
              ) : (
                <span className="form-hint">Competitive national or state entrance exam rank and score details.</span>
              )}
            </div>
          </div>

          {/* Actions Bar */}
          <div className="profile-actions-bar">
            <div>
              {isDirty && (
                <span className="unsaved-indicator" role="status">
                  ● You have unsaved changes
                </span>
              )}
            </div>
            <button
              type="submit"
              className="btn btn-primary save-btn"
              disabled={saving}
              aria-busy={saving}
            >
              {saving ? (
                <>
                  <span className="spin-inline" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Academic Details</span>
              )}
            </button>
          </div>
        </form>
      )}

      {/* ─── Tab 3: Financial Details ─── */}
      {activeTab === 'financial' && (
        <form onSubmit={handleSaveFinancial} className="profile-form-card" noValidate>
          <div className="profile-form-intro">
            <h3 className="profile-form-title">Financial Details</h3>
            <p className="profile-form-desc">
              Your household's annual income, parent or guardian occupation, and dependent family count used to evaluate income-based grant criteria.
            </p>
          </div>

          {/* Important Notice near income */}
          <div className="profile-banner profile-banner-info">
            <span className="profile-banner-icon">ℹ️</span>
            <div>
              <strong>Important Notice:</strong> Eligibility is checked using the values you save.
              Please enter accurate information. Official income certificates are verified by designated verifiers later.
            </div>
          </div>

          {/* Re-verification Warning */}
          {reverifyWarning && (
            <div className="profile-banner profile-banner-warning">
              <span className="profile-banner-icon">⚠️</span>
              <div>{reverifyWarning}</div>
            </div>
          )}

          {/* Global Server Error */}
          {globalError && (
            <div className="profile-banner profile-banner-error" role="alert" aria-live="assertive">
              <span className="profile-banner-icon">❌</span>
              <div>{globalError}</div>
            </div>
          )}

          {/* Success Message */}
          {successMsg && (
            <div className="profile-banner profile-banner-success" role="status" aria-live="polite">
              <span className="profile-banner-icon">✓</span>
              <div>{successMsg}</div>
            </div>
          )}

          <div className="profile-grid">
            {/* 1. Annual Family Income */}
            <div className="form-group col-span-2">
              <label className="form-label" htmlFor="fin-income">
                Annual Family Income (₹) <span className="req-mark">*</span>
              </label>
              <div className="income-input-wrap">
                <span className="currency-prefix">₹</span>
                <input
                  id="fin-income"
                  type="text"
                  inputMode="numeric"
                  placeholder="e.g. 2,50,000"
                  className={`profile-input with-prefix ${fieldErrors.income ? 'has-error' : ''}`}
                  value={formatIndianCurrency(financialForm.income)}
                  onChange={(e) => handleFinancialChange('income', e.target.value)}
                  required
                />
              </div>
              {fieldErrors.income ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.income}
                </span>
              ) : (
                <span className="form-hint">
                  Gross annual household income in rupees. Formats automatically in Indian system while typing (e.g. 4,50,000).
                </span>
              )}
            </div>

            {/* 2. Income Certificate Available */}
            <div className="form-group col-span-2">
              <div className="label-with-action">
                <label className="form-label">
                  Income Certificate Available?
                </label>
                {onNavToDocuments && (
                  <button
                    type="button"
                    className="inline-link-btn"
                    onClick={onNavToDocuments}
                  >
                    📄 Upload income certificate in Documents →
                  </button>
                )}
              </div>
              <div className="toggle-btn-group" role="group" aria-label="Income Certificate Available toggle">
                <button
                  type="button"
                  className={`toggle-pill ${financialForm.incomeCertificateAvailable ? 'active' : ''}`}
                  onClick={() => handleFinancialChange('incomeCertificateAvailable', true)}
                >
                  Yes, I have an official certificate
                </button>
                <button
                  type="button"
                  className={`toggle-pill ${!financialForm.incomeCertificateAvailable ? 'active' : ''}`}
                  onClick={() => handleFinancialChange('incomeCertificateAvailable', false)}
                >
                  No / In Progress
                </button>
              </div>
              <span className="form-hint">
                Select 'Yes' if you have a valid income certificate issued by a Tehsildar, Revenue Officer, or competent authority.
              </span>
            </div>

            {/* 3. Guardian Occupation */}
            <div className="form-group">
              <label className="form-label" htmlFor="fin-guardianOccupation">
                Guardian / Parent Occupation
              </label>
              <input
                id="fin-guardianOccupation"
                type="text"
                placeholder="e.g. Farmer / Primary School Teacher / Daily Wage Earner"
                className={`profile-input ${fieldErrors.guardianOccupation ? 'has-error' : ''}`}
                value={financialForm.guardianOccupation}
                onChange={(e) => handleFinancialChange('guardianOccupation', e.target.value)}
              />
              {fieldErrors.guardianOccupation ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.guardianOccupation}
                </span>
              ) : (
                <span className="form-hint">Primary occupation or livelihood source of the family's main earner.</span>
              )}
            </div>

            {/* 4. Number of Family Members */}
            <div className="form-group">
              <label className="form-label" htmlFor="fin-familyMembers">
                Family Members Count
              </label>
              <input
                id="fin-familyMembers"
                type="number"
                min="1"
                max="30"
                step="1"
                placeholder="e.g. 4"
                className={`profile-input ${fieldErrors.familyMembers ? 'has-error' : ''}`}
                value={financialForm.familyMembers}
                onChange={(e) => handleFinancialChange('familyMembers', e.target.value)}
              />
              {fieldErrors.familyMembers ? (
                <span className="form-error-msg" role="alert">
                  ⚠ {fieldErrors.familyMembers}
                </span>
              ) : (
                <span className="form-hint">Total number of dependent persons living in the household (1 to 30).</span>
              )}
            </div>
          </div>

          {/* Actions Bar */}
          <div className="profile-actions-bar">
            <div>
              {isDirty && (
                <span className="unsaved-indicator" role="status">
                  ● You have unsaved changes
                </span>
              )}
            </div>
            <button
              type="submit"
              className="btn btn-primary save-btn"
              disabled={saving}
              aria-busy={saving}
            >
              {saving ? (
                <>
                  <span className="spin-inline" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Financial Details</span>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
