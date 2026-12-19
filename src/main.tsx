import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ReviewerSetupPage } from './pages/ReviewerSetupPage';
import './index.css';

const reviewerSetupAuth = import.meta.env.VITE_NOVERA_REVIEWER_SETUP_AUTH_URL;
createRoot(document.getElementById('root')!).render(
  reviewerSetupAuth ? <ReviewerSetupPage authUrl={reviewerSetupAuth} /> : <App />,
);
