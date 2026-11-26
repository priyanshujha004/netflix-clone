// src/api/axiosInstance.js
import axios from 'axios';

const rawUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5001';
const baseURL = rawUrl.endsWith('/api') ? rawUrl : `${rawUrl.replace(/\/+$/, '')}/api`;

const axiosInstance = axios.create({
  baseURL,
  withCredentials: true,
});

export default axiosInstance;
