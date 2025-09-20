import React, { useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { db } from "../../firebaseConfig";
import { collection, addDoc, query, where, getDocs } from "firebase/firestore";

// Utility function to get machine IP address
const getMachineIP = async (): Promise<string> => {
  try {
    // Use HTTPS API to avoid mixed content issues
    const response = await fetch("https://api.ipify.org?format=json");
    const data = await response.json();
    if (data.ip) {
      return data.ip;
    }
  } catch (error) {
    console.warn(
      "Could not get public IP, falling back to local network detection"
    );
  }

  // Fallback: try to detect local network IP
  try {
    // Create a dummy peer connection to get local IP
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    return new Promise((resolve) => {
      pc.onicecandidate = (ice) => {
        if (!ice || !ice.candidate || !ice.candidate.candidate) return;
        const myIP =
          /([0-9]{1,3}(\.[0-9]{1,3}){3}|[a-f0-9]{1,4}(:[a-f0-9]{1,4}){7})/.exec(
            ice.candidate.candidate
          )?.[1];
        if (myIP) {
          pc.close();
          resolve(myIP);
        }
      };
      pc.createDataChannel("");
      pc.createOffer().then((offer) => pc.setLocalDescription(offer));

      // Fallback after 3 seconds
      setTimeout(() => {
        pc.close();
        resolve("localhost"); // Use localhost as fallback for development
      }, 3000);
    });
  } catch (error) {
    console.error("Error detecting IP:", error);
    return "localhost"; // Use localhost as fallback for development
  }
};

// Police hierarchy levels
const POLICE_RANKS = {
  SP: { level: 5, name: "Superintendent of Police" },
  DYSP: { level: 4, name: "Deputy Superintendent of Police" },
  PI: { level: 3, name: "Police Inspector" },
  PSI: { level: 2, name: "Police Sub-Inspector" },
  PC: { level: 1, name: "Police Constable" },
} as const;

interface OfficerData {
  name: string;
  id: string;
  rank: keyof typeof POLICE_RANKS;
  department: string;
  policeStation: string;
  phoneNumber: string; // Now required
  email: string;
  supervisorId?: string; // For hierarchy
}

// Twilio SMS service
const sendSMSInvitation = async (
  phoneNumber: string,
  officerId: string,
  name: string
) => {
  try {
    // Get the machine's IP address for the SMS link
    const machineIP = await getMachineIP();
    const loginUrl = `http://${machineIP}:5173/officer-login?id=${officerId}`;

    const response = await fetch("/api/send-sms", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: phoneNumber,
        message: `Welcome to Goa Police Portal, ${name}. Your Officer ID is ${officerId}. Access using IP: ${machineIP}. Full link: ${loginUrl}`,
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to send SMS");
    }

    return true;
  } catch (error) {
    console.error("SMS sending failed:", error);
    return false;
  }
};

const RosterUpload: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [smsProgress, setSmsProgress] = useState("");
  const [uploadProgress, setUploadProgress] = useState("");

  const validateOfficerData = (officer: any): OfficerData | null => {
    // Check if officer object exists
    if (!officer || typeof officer !== "object") {
      console.log("Invalid officer object:", officer);
      return null;
    }

    // Required fields validation - phoneNumber and email are now required
    const requiredFields = [
      "name",
      "id",
      "rank",
      "department",
      "policeStation",
      "phoneNumber",
      "email",
    ];

    for (const field of requiredFields) {
      // Check if field exists and is not empty (handle both string and number types)
      if (!officer[field] && officer[field] !== 0) {
        console.log(`Missing required field ${field} for officer:`, officer);
        return null;
      }

      // Convert to string and check if it's not empty after trimming
      const fieldValue = officer[field].toString().trim();
      if (!fieldValue) {
        console.log(`Empty required field ${field} for officer:`, officer);
        return null;
      }
    }

    // Validate rank against police hierarchy
    const rank = officer.rank.toString().trim().toUpperCase();
    if (!POLICE_RANKS[rank as keyof typeof POLICE_RANKS]) {
      console.log(`Invalid rank ${rank} for officer:`, officer);
      return null;
    }

    // Validate and sanitize phone number - now required
    // Handle both string and number types from Excel
    const phoneNumber = officer.phoneNumber
      .toString()
      .trim()
      .replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(phoneNumber)) {
      console.log(`Invalid phone number ${phoneNumber} for officer:`, officer);
      return null;
    }

    // Validate email format - now required
    const email = officer.email.toString().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      console.log(`Invalid email ${email} for officer:`, officer);
      return null;
    }

    // Sanitize and validate data
    const sanitizedOfficer: OfficerData = {
      name: officer.name.toString().trim().substring(0, 100),
      id: officer.id.toString().trim().substring(0, 50),
      rank: rank as keyof typeof POLICE_RANKS,
      department: officer.department.toString().trim().substring(0, 100),
      policeStation: officer.policeStation.toString().trim().substring(0, 100),
      phoneNumber: phoneNumber,
      email: email.substring(0, 100),
      supervisorId: officer.supervisorId
        ? officer.supervisorId.toString().trim()
        : undefined,
    };

    // Validate ID format (alphanumeric only)
    if (!/^[a-zA-Z0-9]+$/.test(sanitizedOfficer.id)) {
      console.log(
        `Invalid ID format ${sanitizedOfficer.id} for officer:`,
        officer
      );
      return null;
    }

    return sanitizedOfficer;
  };

  // Check if officer ID already exists
  const checkDuplicateOfficer = async (officerId: string): Promise<boolean> => {
    try {
      const q = query(collection(db, "officers"), where("id", "==", officerId));
      const querySnapshot = await getDocs(q);
      return !querySnapshot.empty;
    } catch (error) {
      console.error("Error checking duplicate officer:", error);
      return false; // Continue with upload if check fails
    }
  };

  const processOfficerData = async (data: any[]) => {
    try {
      console.log("Raw parsed data:", data);
      console.log("First row structure:", data[0]);
      console.log("Column names:", data[0] ? Object.keys(data[0]) : "No data");

      // Normalize column names - handle common variations
      const normalizedData = data.map((row) => {
        const normalizedRow: any = {};
        Object.keys(row).forEach((key) => {
          const lowerKey = key.toLowerCase().trim();
          // Map common variations to standard names
          if (
            lowerKey === "string" ||
            lowerKey === "name" ||
            lowerKey === "officer_name" ||
            lowerKey === "full_name"
          ) {
            normalizedRow.name = row[key];
          } else if (
            lowerKey === "id" ||
            lowerKey === "officer_id" ||
            lowerKey === "empid"
          ) {
            normalizedRow.id = row[key];
          } else if (lowerKey === "rank" || lowerKey === "designation") {
            normalizedRow.rank = row[key];
          } else if (lowerKey === "department" || lowerKey === "dept") {
            normalizedRow.department = row[key];
          } else if (
            lowerKey === "policestation" ||
            lowerKey === "police_station" ||
            lowerKey === "station"
          ) {
            normalizedRow.policeStation = row[key];
          } else if (
            lowerKey === "phonenumber" ||
            lowerKey === "phone_number" ||
            lowerKey === "phone" ||
            lowerKey === "mobile"
          ) {
            normalizedRow.phoneNumber = row[key];
          } else if (
            lowerKey === "email" ||
            lowerKey === "email_id" ||
            lowerKey === "emailaddress"
          ) {
            normalizedRow.email = row[key];
          } else if (
            lowerKey === "supervisorid" ||
            lowerKey === "supervisor_id" ||
            lowerKey === "supervisor"
          ) {
            normalizedRow.supervisorId = row[key];
          }
        });
        return normalizedRow;
      });

      console.log("Normalized data:", normalizedData[0]);
      setUploadProgress("Validating data...");

      // Validate parsed data
      if (!normalizedData || normalizedData.length === 0) {
        setError("File is empty or invalid");
        setLoading(false);
        return;
      }

      if (normalizedData.length > 1000) {
        setError("Maximum 1000 officers can be uploaded at once");
        setLoading(false);
        return;
      }

      const validOfficers: OfficerData[] = [];
      const invalidRows: { row: number; reason: string; data: any }[] = [];

      // Validate each officer record
      normalizedData.forEach((officer: any, index: number) => {
        console.log(`Validating row ${index + 1}:`, officer);
        const validatedOfficer = validateOfficerData(officer);
        if (validatedOfficer) {
          validOfficers.push(validatedOfficer);
        } else {
          invalidRows.push({
            row: index + 2, // +2 because index starts at 0 and we have header row
            reason: "Missing required fields or invalid data format",
            data: officer,
          });
        }
      });

      console.log(
        `Validated ${validOfficers.length} officers out of ${normalizedData.length}`
      );
      console.log("Invalid rows details:", invalidRows);

      if (validOfficers.length === 0) {
        const originalColumns = data[0]
          ? Object.keys(data[0]).join(", ")
          : "Unknown";
        const normalizedColumns = normalizedData[0]
          ? Object.keys(normalizedData[0]).join(", ")
          : "Unknown";
        setError(`No valid officer records found in the file. 
        
Original columns detected: ${originalColumns}
Normalized to: ${normalizedColumns}

Required columns: name, id, rank, department, policeStation, phoneNumber, email

Please check your data format and ensure all required fields are present.`);
        setLoading(false);
        return;
      }

      // Upload valid officers to Firebase
      const rosterCollection = collection(db, "officers");
      let uploadedCount = 0;
      let smsSuccessCount = 0;
      let duplicateCount = 0;
      let errorCount = 0;

      setUploadProgress(
        `Starting upload of ${validOfficers.length} officers...`
      );

      for (let i = 0; i < validOfficers.length; i++) {
        const officer = validOfficers[i];

        try {
          setUploadProgress(
            `Processing officer ${i + 1}/${validOfficers.length}: ${officer.name}`
          );

          // Check for duplicates
          const isDuplicate = await checkDuplicateOfficer(officer.id);
          if (isDuplicate) {
            console.log(`Officer ${officer.id} already exists, skipping...`);
            duplicateCount++;
            continue;
          }

          // Prepare officer data for Firebase
          const officerData = {
            name: officer.name,
            id: officer.id,
            rank: officer.rank,
            department: officer.department,
            policeStation: officer.policeStation,
            phoneNumber: officer.phoneNumber,
            email: officer.email,
            hierarchyLevel: POLICE_RANKS[officer.rank].level,
            rankName: POLICE_RANKS[officer.rank].name,
            isActive: false,
            uploadedAt: new Date().toISOString(),
            uploadedBy: "admin",
            ...(officer.supervisorId && { supervisorId: officer.supervisorId }),
          };

          // Add officer to database
          console.log(`Adding officer ${officer.id} to database...`);
          await addDoc(rosterCollection, officerData);
          uploadedCount++;
          console.log(`✅ Successfully uploaded officer: ${officer.id}`);

          // Send SMS invitation only if phone number is available
          if (officer.phoneNumber) {
            setSmsProgress(
              `Sending SMS to ${officer.name} (${uploadedCount}/${validOfficers.length})...`
            );
            try {
              const smsSuccess = await sendSMSInvitation(
                officer.phoneNumber,
                officer.id,
                officer.name
              );
              if (smsSuccess) {
                smsSuccessCount++;
              }
            } catch (smsError) {
              console.warn(`SMS failed for ${officer.id}:`, smsError);
              // Continue with upload even if SMS fails
            }
          }
        } catch (uploadError) {
          console.error(`Error uploading officer ${officer.id}:`, uploadError);
          errorCount++;
        }
      }

      setSmsProgress("");
      setUploadProgress("");

      const successMessage = [
        `Successfully uploaded ${uploadedCount} officers.`,
        smsSuccessCount > 0 ? `SMS sent to ${smsSuccessCount} officers.` : "",
        duplicateCount > 0 ? `Skipped ${duplicateCount} duplicates.` : "",
        errorCount > 0 ? `${errorCount} errors occurred.` : "",
        invalidRows.length > 0
          ? `${invalidRows.length} invalid rows skipped.`
          : "",
      ]
        .filter(Boolean)
        .join(" ");

      setSuccess(successMessage);

      if (uploadedCount === 0) {
        setError(
          "No officers were uploaded. This might be due to duplicates or validation errors."
        );
      }
    } catch (error) {
      console.error("Error processing file:", error);
      setError(
        `Error processing file: ${error instanceof Error ? error.message : "Unknown error"}. Please check the format and try again.`
      );
    } finally {
      setLoading(false);
      setUploadProgress("");
      setSmsProgress("");
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // File size validation (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError("File size must be less than 5MB");
      return;
    }

    // File type validation
    const fileExtension = file.name.split(".").pop()?.toLowerCase();
    if (!fileExtension || !["csv", "xlsx", "xls"].includes(fileExtension)) {
      setError("Please select a CSV or Excel file");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    if (fileExtension === "csv") {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          processOfficerData(results.data);
        },
        error: (error) => {
          console.error("Error parsing CSV:", error);
          setError("Error parsing CSV file. Please check the file format.");
          setLoading(false);
        },
      });
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = e.target?.result;
          const workbook = XLSX.read(data, { type: "binary" });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const json = XLSX.utils.sheet_to_json(worksheet);
          processOfficerData(json);
        } catch (error) {
          console.error("Error parsing Excel file:", error);
          setError("Error parsing Excel file. Please check the file format.");
          setLoading(false);
        }
      };
      reader.readAsBinaryString(file);
    }
  };

  return (
    <div>
      <h2>Police Roster Upload</h2>
      <div style={{ marginBottom: "20px" }}>
        <p>
          <strong>CSV or Excel Format Requirements:</strong>
        </p>
        <ul style={{ textAlign: "left", fontSize: "14px" }}>
          <li>
            <strong>Required columns:</strong> name, id, rank, department,
            policeStation, phoneNumber, email
          </li>
          <li>
            <strong>Optional columns:</strong> supervisorId
          </li>
          <li>
            <strong>Valid ranks:</strong> SP, DYSP, PI, PSI, PC
          </li>
          <li>
            <strong>Phone format:</strong> 10-digit Indian mobile number (e.g.,
            9876543210)
          </li>
          <li>
            <strong>Email format:</strong> Valid email address (e.g.,
            officer@goapolice.gov.in)
          </li>
          <li>Maximum 1000 officers per upload</li>
          <li>File size limit: 5MB</li>
        </ul>
        <div
          style={{
            marginTop: "10px",
            padding: "10px",
            backgroundColor: "#f0f8ff",
            border: "1px solid #cce7ff",
            borderRadius: "4px",
          }}
        >
          <strong>Sample CSV format:</strong>
          <br />
          <code>
            name,id,rank,department,policeStation,phoneNumber,email
            <br />
            John
            Doe,OFF001,PI,Traffic,Panaji,9876543210,john.doe@goapolice.gov.in
          </code>
        </div>
      </div>

      <input
        type="file"
        id="rosterFile"
        name="rosterFile"
        accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
        onChange={handleFileUpload}
        disabled={loading}
        style={{ marginBottom: "20px" }}
      />

      {loading && <p style={{ color: "blue" }}>Processing and uploading...</p>}
      {uploadProgress && <p style={{ color: "blue" }}>{uploadProgress}</p>}
      {smsProgress && <p style={{ color: "orange" }}>{smsProgress}</p>}
      {error && <p style={{ color: "red" }}>{error}</p>}
      {success && <p style={{ color: "green" }}>{success}</p>}
    </div>
  );
};

export default RosterUpload;
