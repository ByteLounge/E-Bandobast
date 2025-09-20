# E-Bandobast

This is a comprehensive web application designed for the Goa Police Department to efficiently manage and monitor its officers. The system provides a real-time monitoring solution with features for roster management, deployment planning, and secure access for different user roles.

## Features

### Admin Features

*   **Admin Dashboard:** A central hub for administrators to oversee all operations.
*   **Real-time Officer Monitoring:** Track the live location of on-duty officers.
*   **Roster Management:** Easily upload and manage officer schedules.
*   **Deployment Plan:** Create and manage deployment strategies for officers.
*   **Geofence Alerts:** Set up geographical boundaries and receive alerts when officers enter or exit them.
*   **Hierarchy Management:** Manage the organizational structure of the police force.
*   **Supervisor Approval:** A workflow for supervisors to approve officer-related requests.
*   **Secure Authentication:** Secure login portal for administrators.
*   **SMS Integration:** Send notifications and alerts to officers via SMS.

### Officer Features

*   **Officer View:** A dedicated interface for officers to view their assignments and other relevant information.
*   **Secure Login:** Officers can log in securely to access their information.

## Tech Stack

*   **Frontend:** React, TypeScript, Vite
*   **Backend:** Node.js, Express
*   **Database & Auth:** Firebase (Authentication, Data Connect)
*   **SMS Service:** Twilio
*   **Deployment Environment:** Configured for Project IDX

## Getting Started

Follow these instructions to get a copy of the project up and running on your local machine for development and testing purposes.

### Prerequisites

*   [Node.js](https://nodejs.org/) (v20 or higher)
*   [npm](https://www.npmjs.com/) (comes with Node.js)
*   A [Firebase](https://firebase.google.com/) project
*   A [Twilio](https://www.twilio.com/) account for SMS services

### Installation

1.  **Clone the repository:**
    ```sh
    git clone <repository-url>
    cd <repository-directory>
    ```

2.  **Install dependencies:**
    ```sh
    npm install
    ```

3.  **Configure Firebase:**
    *   Rename or copy `src/firebaseConfig.example.ts` to `src/firebaseConfig.ts`.
    *   Open `src/firebaseConfig.ts` and replace the placeholder configuration with your actual Firebase project credentials.

4.  **Configure Backend Services:**
    *   You will need to set up your API keys and environment variables for backend services like Twilio SMS. This is typically done in a `.env` file at the root of the project or directly in your deployment environment. Create a `.env` file and add the following:

    ```
    TWILIO_ACCOUNT_SID=your_twilio_account_sid
    TWILIO_AUTH_TOKEN=your_twilio_auth_token
    TWILIO_PHONE_NUMBER=your_twilio_phone_number
    ```
    *   Ensure the backend server code in `server.cjs` and `api/sms-service.js` is correctly configured to use these variables.

## Running the Project

To start the development server, run the following command:

```sh
npm run dev
```

This will start the Vite development server, and you can access the application in your browser, typically at `http://localhost:5173`.

## Available Scripts

*   `npm run dev`: Starts the development server.
*   `npm run build`: Builds the application for production.
*   `npm run lint`: Lints the source code.
*   `npm run preview`: Serves the production build locally.
