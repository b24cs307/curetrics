import { Route, Routes } from 'react-router-dom';
import './healthcare.css';
import { CareProvider } from './context/CareContext';
import { CareLayout } from './components/CareLayout';
import { CareHome, CustomerDashboardPage } from './pages/care/CareHome';
import {
  AddressesPage,
  CustomerLoginPage,
  CustomerRegisterPage,
  ForgotPasswordPage,
  ProfilePage,
} from './pages/care/AuthPages';
import {
  AppointmentBookingPage,
  AppointmentConfirmationPage,
  DiseaseAndSpecialtyPage,
  DoctorDetailsPage,
  DoctorListPage,
  HospitalDetailsPage,
  HospitalSearchPage,
  MyAppointmentsPage,
  PaymentPage,
} from './pages/care/HospitalBookingFlow';
import {
  HomeBloodCollectionPage,
  LabBookingHistoryPage,
  LabDetailsPage,
  LabSearchPage,
  LabTestsComparePage,
  MedicalReportsPage,
} from './pages/care/LabsAndReports';
import { RideBookingPage, RideHistoryPage } from './pages/care/RidesPages';
import { MedicineOrdersPage, MedicineRemindersPage, PharmacyPage } from './pages/care/PharmacyAndReminders';
import {
  AboutCarePage,
  CustomerSupportPage,
  DoctorChatPage,
  EmergencyPage,
  NotificationsPage,
} from './pages/care/SupportAndEmergency';

function CareLegal({ terms = false }: { terms?: boolean }) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-4">
      <span className="text-xs font-bold uppercase tracking-widest text-sky-600">{terms ? 'Terms & Conditions' : 'Privacy Policy'}</span>
      <h1 className="text-3xl font-extrabold text-slate-900">
        {terms ? 'CureTrics Healthcare Terms & Conditions' : 'CureTrics Healthcare Privacy Policy'}
      </h1>
      <div className="care-card p-6 space-y-4 text-sm text-slate-600 leading-relaxed">
        {terms ? (
          <>
            <p>CureTrics Healthcare connects customers with approved hospitals, verified doctors, accredited laboratories, transport providers, and licensed pharmacies. Appointments are confirmed once accepted by the provider.</p>
            <p>LOW, MEDIUM, and HIGH booking tiers apply solely to scheduling assistance and never indicate medical urgency. Emergency SOS access is always free and directs you to India&apos;s emergency number 112 without promising automatic ambulance dispatch until confirmed.</p>
            <p>Payments and refunds are processed via Razorpay or configured payment modes with server-side signature verification.</p>
          </>
        ) : (
          <>
            <p>CureTrics stores your account details, saved addresses, appointments, laboratory bookings, and optional medical history (only with your explicit consent) in an encrypted PostgreSQL database.</p>
            <p>Medical reports, prescriptions, and doctor-patient chat conversations are restricted to authorized participants only and are never exposed publicly.</p>
          </>
        )}
      </div>
    </div>
  );
}

export default function Healthcare() {
  return (
    <CareProvider>
      <CareLayout>
        <Routes>
          <Route path="/care" element={<CareHome />} />
          <Route path="/care/about" element={<AboutCarePage />} />
          <Route path="/care/register" element={<CustomerRegisterPage />} />
          <Route path="/care/login" element={<CustomerLoginPage />} />
          <Route path="/care/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/care/dashboard" element={<CustomerDashboardPage />} />
          <Route path="/care/hospitals" element={<HospitalSearchPage />} />
          <Route path="/care/hospitals/:id" element={<HospitalDetailsPage />} />
          <Route path="/care/specialties" element={<DiseaseAndSpecialtyPage />} />
          <Route path="/care/doctors" element={<DoctorListPage />} />
          <Route path="/care/doctors/:id" element={<DoctorDetailsPage />} />
          <Route path="/care/book/:hospitalId/:doctorId" element={<AppointmentBookingPage />} />
          <Route path="/care/payment/:entityType/:entityId" element={<PaymentPage />} />
          <Route path="/care/appointments/confirmation/:id" element={<AppointmentConfirmationPage />} />
          <Route path="/care/appointments" element={<MyAppointmentsPage />} />
          <Route path="/care/labs" element={<LabSearchPage />} />
          <Route path="/care/labs/:id" element={<LabDetailsPage />} />
          <Route path="/care/lab-tests" element={<LabTestsComparePage />} />
          <Route path="/care/home-collection" element={<HomeBloodCollectionPage />} />
          <Route path="/care/lab-bookings" element={<LabBookingHistoryPage />} />
          <Route path="/care/reports" element={<MedicalReportsPage />} />
          <Route path="/care/rides" element={<RideBookingPage />} />
          <Route path="/care/rides/history" element={<RideHistoryPage />} />
          <Route path="/care/pharmacy" element={<PharmacyPage />} />
          <Route path="/care/orders" element={<MedicineOrdersPage />} />
          <Route path="/care/reminders" element={<MedicineRemindersPage />} />
          <Route path="/care/chat" element={<DoctorChatPage />} />
          <Route path="/care/support" element={<CustomerSupportPage />} />
          <Route path="/care/emergency" element={<EmergencyPage />} />
          <Route path="/care/profile" element={<ProfilePage />} />
          <Route path="/care/addresses" element={<AddressesPage />} />
          <Route path="/care/notifications" element={<NotificationsPage />} />
          <Route path="/care/privacy" element={<CareLegal />} />
          <Route path="/care/terms" element={<CareLegal terms />} />
          <Route path="*" element={<CareHome />} />
        </Routes>
      </CareLayout>
    </CareProvider>
  );
}
