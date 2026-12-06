# Admin Booking Flow Documentation

A comprehensive guide to the Admin Booking Flow that mirrors the existing user booking process with controlled admin extensions for provider selection and customer selection.

## 🎯 Overview

The Admin Booking Flow follows the **exact same 5-step Calendly-style flow** as the customer booking system, but with additional admin capabilities:

- **Service Provider Selection**: Manually assign service providers
- **Customer Selection**: Choose existing org-users or enter external customers
- **Payment Control**: Process payment or create internal bookings
- **Enhanced Management**: Full booking lifecycle control
- **Multi-Person Booking**: Support for booking multiple guests with individual time slots
- **Location Flexibility**: Support for merchant location, customer address, new address, or WhatsApp location

### **Flow Summary**

```
Step 1: Select a Day (Calendar View)
    ↓
Step 2: Select a Time (Available Slots)
    ↓
Step 3: Enter Details (Customer + Provider Selection)
    ↓
Step 4: Select Location (Service Location)
    ↓
Step 5: Confirm & Schedule (Payment Processing)
```

### **Key Implementation Details**

- **Data Storage**: Admin bookings with payment processing are stored in the **Orders collection** (not Bookings collection)
- **Payment Integration**: Uses Flutterwave payment gateway with automatic pricing calculation
- **Provider Assignment**: Supports both manual assignment during booking creation and post-booking assignment
- **Customer Lookup**: Handles both existing organization users (via customUserId) and external customers
- **Location Validation**: Supports multiple location types with proper validation for each type

---

## 📅 Step 1: Select a Day

**Purpose**: Admin sees monthly calendar view and selects an available day (identical to customer flow).

### **Endpoint**: Get Available Days

```http
GET /api/admin/booking/available-days
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}"
}
```

### **Query Parameters**

| Parameter   | Type   | Required | Description                    |
| ----------- | ------ | -------- | ------------------------------ |
| `month`     | number | ✅       | Month (1-12)                   |
| `year`      | number | ✅       | Year (e.g., 2024)              |
| `serviceId` | string | ❌       | Specific service ID (optional) |

### **Request Example**

```javascript
GET /api/admin/booking/available-days?month=1&year=2024&serviceId=service_456
```

### **Response**

```json
{
  "success": true,
  "data": {
    "availableDays": ["2024-01-15", "2024-01-16", "2024-01-18", "2024-01-22"],
    "month": 1,
    "year": 2024,
    "total": 4
  },
  "message": "Found 4 available days"
}
```

---

## ⏰ Step 2: Select a Time

**Purpose**: Admin sees available time slots for selected day and picks a time (identical to customer flow).

### **Endpoint**: Get Available Slots

```http
GET /api/admin/booking/available-slots
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}"
}
```

### **Query Parameters**

| Parameter   | Type   | Required | Description                    |
| ----------- | ------ | -------- | ------------------------------ |
| `date`      | string | ✅       | Selected date (YYYY-MM-DD)     |
| `serviceId` | string | ❌       | Specific service ID (optional) |

### **Request Example**

```javascript
GET /api/admin/booking/available-slots?date=2024-01-15&serviceId=service_456
```

### **Response**

```json
{
  "success": true,
  "data": {
    "date": "2024-01-15",
    "slots": [
      {
        "datetime": "2024-01-15T09:00:00.000Z",
        "time": "09:00",
        "displayTime": "9:00 AM"
      },
      {
        "datetime": "2024-01-15T10:00:00.000Z",
        "time": "10:00",
        "displayTime": "10:00 AM"
      }
    ],
    "total": 2
  },
  "message": "Found 2 available time slots"
}
```

---

## 👤 Step 3: Enter Details (Admin Extensions)

**Purpose**: Admin enters booking details with additional capabilities for customer and provider selection.

### **🔧 Admin Extension 1: Get Organization Users**

**Endpoint**: Get Organization Users for Customer Selection

```http
GET /api/admin/booking/organization-users
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}"
}
```

### **Query Parameters**

| Parameter | Type   | Required | Description                  |
| --------- | ------ | -------- | ---------------------------- |
| `search`  | string | ❌       | Search by name, email, or ID |
| `page`    | number | ❌       | Page number (default: 1)     |
| `limit`   | number | ❌       | Items per page (default: 20) |

### **Request Example**

```javascript
GET /api/admin/booking/organization-users?search=john&page=1&limit=10
```

### **Response**

```json
{
  "success": true,
  "data": {
    "users": [
      {
        "id": "user_123",
        "name": "John Doe",
        "email": "john@example.com",
        "customUserId": "ORG001",
        "phoneNumber": "+1234567890",
        "status": "active"
      }
    ],
    "total": 1,
    "pagination": {
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
  },
  "message": "Found 1 organization users"
}
```

### **🔧 Admin Extension 2: Get Service Providers**

**Endpoint**: Get Service Providers for Manual Assignment

```http
GET /api/admin/booking/service-providers
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}"
}
```

### **Query Parameters**

| Parameter   | Type   | Required | Description                     |
| ----------- | ------ | -------- | ------------------------------- |
| `serviceId` | string | ❌       | Filter by service compatibility |

### **Request Example**

```javascript
GET /api/admin/booking/service-providers?serviceId=service_456
```

### **Response**

```json
{
  "success": true,
  "data": {
    "providers": [
      {
        "id": "provider_123",
        "providerId": "000001",
        "name": "Jane Smith",
        "email": "jane@example.com",
        "phoneNumber": "+1234567890",
        "specialties": ["Hair Styling", "Makeup"],
        "rating": 4.8,
        "completedTasks": 45,
        "totalBookings": 50,
        "isAvailable": true,
        "availabilityHours": "9 AM - 5 PM",
        "maxConcurrentBookings": 5,
        "serviceProviderFee": 5000,
        "serviceProviderFeeCurrency": "NGN",
        "serviceProviderFeeFrequency": "per-service"
      }
    ],
    "total": 1
  },
  "message": "Found 1 available service providers"
}
```

### **Technical Implementation**

The endpoint uses the `findAvailableProviders` repository method which automatically filters by:

- `status: 'active'` - Only active service providers
- `isAvailable: true` - Only providers currently accepting bookings
- `organizationId` - Only providers from admin's organization

**Provider Data Enrichment**: Each provider is enriched with user information from the linked User model via `userId` field.

---

## 📍 Step 4: Select Location

**Purpose**: Admin selects where the service will be provided (identical to customer flow).

### **Endpoint 1**: Get Location Options

```http
GET /api/admin/booking/location-options
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}"
}
```

### **Query Parameters**

| Parameter   | Type   | Required | Description           |
| ----------- | ------ | -------- | --------------------- |
| `serviceId` | string | ❌       | Service ID (optional) |

### **Request Example**

```javascript
GET /api/admin/booking/location-options?serviceId=service_456
```

### **Response**

```json
{
  "success": true,
  "data": {
    "organizationName": "Vestradat Tailoring",
    "locationOptions": {
      "merchantLocation": {
        "type": "merchant_location",
        "label": "Merchant's registered location",
        "address": "123 Fashion Street, Lagos, Nigeria",
        "organizationName": "Vestradat Tailoring",
        "requiresInput": false
      },
      "customerAddress": {
        "type": "customer_address",
        "label": "Customer's registered address",
        "description": "Uses customer's saved address from profile",
        "requiresInput": false
      },
      "newAddress": {
        "type": "new_address",
        "label": "New address",
        "description": "Enter a new address for this booking",
        "requiresInput": true,
        "inputType": "text",
        "placeholder": "Enter full address"
      },
      "whatsappLocation": {
        "type": "whatsapp_location",
        "label": "WhatsApp location link",
        "description": "Share location from WhatsApp",
        "requiresInput": true,
        "inputType": "url",
        "placeholder": "Paste WhatsApp location URL"
      }
    },
    "defaultOption": "merchant_location"
  },
  "message": "Location options retrieved successfully"
}
```

### **Endpoint 2**: Validate Location Selection

```http
POST /api/admin/booking/validate-location
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}",
  "Content-Type": "application/json"
}
```

### **Request Body**

```json
{
  "locationType": "new_address",
  "address": "456 Customer Street, Abuja, Nigeria",
  "whatsappLocationUrl": "",
  "customerEmail": "john@example.com"
}
```

### **Response Examples**

**Success Response:**

```json
{
  "success": true,
  "data": {
    "valid": true,
    "locationType": "new_address",
    "address": "456 Customer Street, Abuja, Nigeria",
    "message": "New address validated"
  },
  "message": "Location selection validated successfully"
}
```

---

## ✅ Step 5: Confirm & Schedule (Admin Extensions)

**Purpose**: Admin reviews booking summary and creates booking with optional payment processing.

### **Endpoint**: Create Admin Booking

```http
POST /api/admin/booking/create
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}",
  "Content-Type": "application/json"
}
```

### **Request Body**

```json
{
  "serviceId": "gallery_item_123",
  "serviceName": "Body Measurement Service",
  "servicePrice": 15000,

  "customerType": "existing",
  "customerId": "001-ORG-NSHTX9",
  "customerName": "John Doe",
  "customerEmail": "john@example.com",
  "customerPhone": "+1234567890",

  "primarySlot": "2024-01-15T09:00:00.000Z",
  "guests": [
    {
      "name": "Jane Doe",
      "firstName": "Jane",
      "lastName": "Doe",
      "email": "jane@example.com",
      "age": 25,
      "slotDateTime": "2024-01-15T10:00:00.000Z",
      "notes": "Prefers natural styling"
    }
  ],

  "location": {
    "type": "new_address",
    "address": "456 Customer Street, Abuja, Nigeria"
  },

  "customerNotes": "Please prepare measurement tools",

  "serviceProviderId": "67890abcdef1234567890123",
  "paymentType": "upfront",
  "upfrontPercentage": 50,
  "processPayment": true,

  "bookedByAdmin": true,
  "adminId": "admin_user_id",
  "assignedProviderId": "67890abcdef1234567890123"
}
```

### **Request Fields**

#### **Service Information**

| Field          | Type   | Required | Description         |
| -------------- | ------ | -------- | ------------------- |
| `serviceId`    | string | ✅       | Gallery item ID     |
| `serviceName`  | string | ✅       | Service name        |
| `servicePrice` | number | ✅       | Total service price |

#### **Customer Selection (Admin Extension)**

| Field           | Type   | Required | Description                                                                        |
| --------------- | ------ | -------- | ---------------------------------------------------------------------------------- |
| `customerType`  | string | ✅       | "existing" or "external"                                                           |
| `customerId`    | string | ❌       | Required if customerType is "existing" - Use customUserId (e.g., "001-ORG-NSHTX9") |
| `customerName`  | string | ❌       | Required if customerType is "external"                                             |
| `customerEmail` | string | ❌       | Required if customerType is "external"                                             |
| `customerPhone` | string | ❌       | Optional customer phone                                                            |

#### **Booking Information**

| Field           | Type   | Required | Description                                   |
| --------------- | ------ | -------- | --------------------------------------------- |
| `primarySlot`   | string | ✅       | Selected time slot (ISO)                      |
| `guests`        | array  | ❌       | Optional guest bookings with individual slots |
| `location`      | object | ✅       | Location information                          |
| `customerNotes` | string | ❌       | Customer instructions                         |

#### **Guest Information Structure**

| Field          | Type   | Required | Description             |
| -------------- | ------ | -------- | ----------------------- |
| `name`         | string | ✅       | Guest full name         |
| `firstName`    | string | ❌       | Guest first name        |
| `lastName`     | string | ❌       | Guest last name         |
| `email`        | string | ❌       | Guest email address     |
| `age`          | number | ❌       | Guest age               |
| `slotDateTime` | string | ✅       | Guest's time slot (ISO) |
| `notes`        | string | ❌       | Guest-specific notes    |

#### **Admin Extensions**

| Field                | Type    | Required | Description                                   |
| -------------------- | ------- | -------- | --------------------------------------------- |
| `serviceProviderId`  | string  | ❌       | Manual provider assignment (MongoDB ObjectId) |
| `paymentType`        | string  | ❌       | "upfront", "full" (default: "upfront")        |
| `upfrontPercentage`  | number  | ❌       | Upfront payment % (default: 50)               |
| `processPayment`     | boolean | ❌       | Process payment or not (default: true)        |
| `bookedByAdmin`      | boolean | ❌       | Admin booking flag (auto-set)                 |
| `adminId`            | string  | ❌       | Admin user ID (auto-set)                      |
| `assignedProviderId` | string  | ❌       | Provider assignment metadata                  |

### **Response (With Payment Processing)**

```json
{
  "success": true,
  "data": {
    "booking": {
      "orderId": "67890abcdef1234567890123",
      "paymentLink": "https://checkout.flutterwave.com/v3/hosted/pay/abc123",
      "transactionId": "VESTRADAT_1737724200123_1",
      "amount": 15000,
      "paymentType": "upfront",
      "totalPersons": 2,
      "assignedProvider": "Manually assigned",
      "location": {
        "type": "new_address",
        "address": "456 Customer Street, Abuja, Nigeria"
      },
      "pricingBreakdown": {
        "baseProductPrice": 15000,
        "numberOfPersons": 2,
        "totalServicePrice": 30000,
        "upfrontPercentage": 50,
        "upfrontAmount": 15000,
        "remainingBalance": 15000,
        "subServices": [],
        "subServicesTotal": 0,
        "hasSubServices": false,
        "mainServiceAmount": 15000,
        "totalPaymentAmount": 15000,
        "paymentType": "upfront",
        "paymentNumber": 1,
        "paymentOptions": {
          "upfront": {
            "available": true,
            "amount": 15000,
            "percentage": 50,
            "remainingBalance": 15000
          },
          "full": {
            "available": true,
            "amount": 30000,
            "percentage": 100,
            "remainingBalance": 0
          }
        }
      }
    }
  },
  "message": "Admin booking created successfully with payment processing"
}
```

### **Response (Without Payment Processing)**

```json
{
  "success": true,
  "data": {
    "booking": {
      "bookingId": "BK1737724200123ABC",
      "taskId": "TSK1737724200123DEF",
      "status": "confirmed",
      "slotDateTime": "2024-01-15T09:00:00.000Z",
      "totalPersons": 2,
      "fee": 15000,
      "location": {
        "type": "new_address",
        "address": "456 Customer Street, Abuja, Nigeria"
      },
      "assignedProvider": "Manually assigned"
    }
  },
  "message": "Admin booking created successfully without payment processing"
}
```

---

## 📋 Admin Booking Management

### **Get Admin Bookings**

```http
GET /api/admin/bookings
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}"
}
```

### **Query Parameters**

| Parameter | Type   | Required | Description                  |
| --------- | ------ | -------- | ---------------------------- |
| `page`    | number | ❌       | Page number (default: 1)     |
| `limit`   | number | ❌       | Items per page (default: 50) |
| `status`  | string | ❌       | Filter by status             |
| `date`    | string | ❌       | Filter by date (YYYY-MM-DD)  |

### **Response**

```json
{
  "success": true,
  "data": {
    "bookings": [
      {
        "bookingId": "BK1737724200123ABC",
        "orderId": "67890abcdef1234567890123",
        "taskId": "TSK1737724200123DEF",
        "serviceName": "Body Measurement Service",
        "serviceId": "gallery_item_123",
        "serviceImage": "https://example.com/service.jpg",
        "customer": {
          "name": "John Doe",
          "email": "john@example.com",
          "phone": "+1234567890",
          "customUserId": "001-ORG-NSHTX9"
        },
        "bookingDate": "2024-01-15",
        "bookingTime": "09:00",
        "duration": 60,
        "location": {
          "type": "new_address",
          "address": "456 Customer Street, Abuja, Nigeria"
        },
        "bookedForPersons": [
          {
            "name": "John Doe",
            "firstName": "John",
            "lastName": "Doe",
            "email": "john@example.com",
            "slotDateTime": "2024-01-15T09:00:00.000Z",
            "notes": "",
            "isMainBooker": true
          },
          {
            "name": "Jane Doe",
            "firstName": "Jane",
            "lastName": "Doe",
            "email": "jane@example.com",
            "slotDateTime": "2024-01-15T10:00:00.000Z",
            "notes": "Prefers natural styling",
            "isMainBooker": false
          }
        ],
        "totalPersons": 2,
        "notes": "Please prepare measurement tools",
        "bookingStatus": "scheduled",
        "orderStatus": "fully_paid",
        "paymentStatus": "paid",
        "totalAmount": 30000,
        "amountPaid": 15000,
        "assignedProviders": [
          {
            "providerId": "67890abcdef1234567890123",
            "name": "Jane Smith",
            "email": "jane@example.com"
          }
        ],
        "hasAssignedProvider": true,
        "createdAt": "2024-01-15T08:00:00.000Z",
        "updatedAt": "2024-01-15T08:30:00.000Z",
        "bookedByAdmin": true,
        "itemType": "service"
      }
    ],
    "total": 1,
    "pagination": {
      "page": 1,
      "limit": 50,
      "totalPages": 1
    }
  },
  "message": "Admin bookings retrieved successfully"
}
```

### **Get Single Booking Details**

```http
GET /api/admin/bookings/{bookingId}
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}"
}
```

### **Response**

```json
{
  "success": true,
  "data": {
    "booking": {
      "bookingId": "BK1737724200123ABC",
      "orderId": "67890abcdef1234567890123",
      "taskId": "TSK1737724200123DEF",
      "customerName": "John Doe",
      "customerEmail": "john@example.com",
      "customerPhone": "+1234567890",
      "customUserId": "001-ORG-NSHTX9",
      "serviceName": "Body Measurement Service",
      "servicePrice": 15000,
      "slotDateTime": "2024-01-15T09:00:00.000Z",
      "status": "confirmed",
      "totalPersons": 2,
      "assignedProvider": "Jane Smith",
      "location": {
        "type": "new_address",
        "address": "456 Customer Street, Abuja, Nigeria"
      },
      "paymentStatus": "paid",
      "paymentType": "upfront",
      "amountPaid": 15000,
      "totalAmount": 30000,
      "remainingBalance": 15000,
      "bookedForPersons": [
        {
          "name": "John Doe",
          "email": "john@example.com",
          "slotDateTime": "2024-01-15T09:00:00.000Z",
          "isMainBooker": true
        },
        {
          "name": "Jane Doe",
          "email": "jane@example.com",
          "slotDateTime": "2024-01-15T10:00:00.000Z",
          "isMainBooker": false
        }
      ],
      "createdAt": "2024-01-15T08:00:00.000Z"
    }
  },
  "message": "Booking details retrieved successfully"
}
```

### **Update Booking Status**

```http
PUT /api/admin/bookings/{bookingId}/status
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}",
  "Content-Type": "application/json"
}
```

### **Request Body**

```json
{
  "status": "rescheduled",
  "newDate": "2024-01-16",
  "newTime": "10:00",
  "adminNotes": "Customer requested reschedule"
}
```

### **Response**

```json
{
  "success": true,
  "data": {
    "booking": {
      "bookingId": "BK1737724200123ABC",
      "status": "rescheduled",
      "slotDateTime": "2024-01-16T10:00:00.000Z",
      "adminNotes": "Customer requested reschedule"
    }
  },
  "message": "Booking rescheduled successfully"
}
```

### **Assign Service Provider**

```http
POST /api/admin/bookings/{bookingId}/assign-provider
```

### **Headers**

```json
{
  "Authorization": "Bearer {admin_token}",
  "Content-Type": "application/json"
}
```

### **Request Body**

```json
{
  "serviceProviderId": "67890abcdef1234567890123"
}
```

### **Response**

```json
{
  "success": true,
  "data": {
    "booking": {
      "bookingId": "BK1737724200123ABC",
      "serviceProviderId": "user_uuid_from_provider",
      "status": "confirmed"
    },
    "provider": {
      "id": "67890abcdef1234567890123",
      "providerId": "000001",
      "name": "Jane Smith",
      "email": "jane@example.com"
    }
  },
  "message": "Service provider assigned successfully"
}
```

---

## 🔄 Payment Verification Endpoints

### **Verify Payment Status**

```http
POST /api/orders/public/verify
```

### **Headers**

```json
{
  "Content-Type": "application/json"
}
```

### **Request Body**

```json
{
  "transactionId": "VESTRADAT_1737724200123_1"
}
```

### **Response**

```json
{
  "success": true,
  "data": {
    "order": {
      "orderId": "67890abcdef1234567890123",
      "orderStatus": "fully_paid",
      "paymentStatus": "successful",
      "totalAmountPaid": 15000,
      "serviceBooking": {
        "bookingId": "BK1737724200123ABC",
        "taskId": "TSK1737724200123DEF",
        "bookingStatus": "scheduled",
        "assignedProviders": [
          {
            "providerId": "67890abcdef1234567890123",
            "name": "Jane Smith"
          }
        ]
      }
    }
  },
  "message": "Payment verified successfully"
}
```

---

## 🔄 Complete Admin Booking Flow Implementation

### **Frontend Flow Example**

```javascript
// Step 1: Get available days (identical to customer flow)
const availableDays = await fetch(
  "/api/admin/booking/available-days?month=1&year=2024",
  {
    headers: { Authorization: `Bearer ${adminToken}` },
  },
);

// Step 2: Get available slots (identical to customer flow)
const availableSlots = await fetch(
  "/api/admin/booking/available-slots?date=2024-01-15",
  {
    headers: { Authorization: `Bearer ${adminToken}` },
  },
);

// Step 3: Get organization users for customer selection (admin extension)
const orgUsers = await fetch(
  "/api/admin/booking/organization-users?search=john",
  {
    headers: { Authorization: `Bearer ${adminToken}` },
  },
);

// Step 3: Get service providers for manual assignment (admin extension)
const providers = await fetch("/api/admin/booking/service-providers", {
  headers: { Authorization: `Bearer ${adminToken}` },
});

// Step 4: Get location options (identical to customer flow)
const locationOptions = await fetch("/api/admin/booking/location-options", {
  headers: { Authorization: `Bearer ${adminToken}` },
});

// Step 4: Validate location selection (identical to customer flow)
const locationValidation = await fetch("/api/admin/booking/validate-location", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${adminToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    locationType: "new_address",
    address: "456 Customer Street",
  }),
});

// Step 5: Create admin booking (admin extension with payment control)
const adminBooking = await fetch("/api/admin/booking/create", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${adminToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    serviceId: "gallery_item_123",
    serviceName: "Body Measurement Service",
    servicePrice: 15000,
    customerType: "existing",
    customerId: "001-ORG-NSHTX9", // Use customUserId format
    primarySlot: "2024-01-15T09:00:00.000Z",
    guests: [
      {
        name: "Jane Doe",
        firstName: "Jane",
        lastName: "Doe",
        email: "jane@example.com",
        slotDateTime: "2024-01-15T10:00:00.000Z",
        notes: "Prefers natural styling",
      },
    ],
    location: { type: "new_address", address: "456 Customer Street" },
    serviceProviderId: "67890abcdef1234567890123", // MongoDB ObjectId
    processPayment: true,
    paymentType: "upfront",
    upfrontPercentage: 50,
  }),
});

// Payment verification after successful payment
const paymentVerification = await fetch("/api/orders/public/verify", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    transactionId: "VESTRADAT_1737724200123_1",
  }),
});

// Get admin bookings for management
const adminBookings = await fetch("/api/admin/bookings?page=1&limit=50", {
  headers: { Authorization: `Bearer ${adminToken}` },
});

// Assign provider to existing booking
const providerAssignment = await fetch(
  "/api/admin/bookings/BK1737724200123ABC/assign-provider",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      serviceProviderId: "67890abcdef1234567890123",
    }),
  },
);
```

---

## 🎯 Key Differences from Customer Flow

### **Identical Components**

- ✅ **Step 1**: Calendar view with available days
- ✅ **Step 2**: Time slot selection
- ✅ **Step 4**: Location options and validation
- ✅ **Payment Processing**: Same Flutterwave integration

### **Admin Extensions**

- 🔧 **Customer Selection**: Choose existing org-user or enter external customer
- 🔧 **Provider Assignment**: Manually assign service provider to booking
- 🔧 **Payment Control**: Choose to process payment or create internal booking
- 🔧 **Enhanced Management**: Update status, reschedule, assign providers

### **Service Restrictions**

- ✅ **Organization Scope**: Admin can only book services from their organization
- ✅ **Gallery Integration**: Services must exist in organization's gallery
- ✅ **Permission Control**: Requires proper admin permissions

---

## 🔒 Security & Authorization

### **Authentication Requirements**

- ✅ **Admin Token**: All endpoints require valid admin JWT token
- ✅ **Organization Isolation**: Data filtered by admin's organizationId
- ✅ **Permission Checks**: Role-based access control enforced

### **Data Validation**

- ✅ **Service Ownership**: Verify service belongs to admin's organization
- ✅ **Customer Validation**: Verify org-user exists for existing customer type (uses customUserId lookup)
- ✅ **Provider Validation**: Verify provider belongs to organization (handles MongoDB ObjectId)
- ✅ **Slot Availability**: Check availability before booking creation
- ✅ **Location Validation**: Support both camelCase and snake_case field names

### **Business Logic**

- ✅ **Concurrent Limits**: Respect provider availability limits
- ✅ **Booking Conflicts**: Prevent double-booking of slots
- ✅ **Payment Integration**: Secure payment processing with Flutterwave
- ✅ **Multi-Person Pricing**: Automatic calculation based on number of persons
- ✅ **Notification System**: Automated notifications to providers and customers

### **Implementation-Specific Details**

- **Customer ID Format**: Frontend sends customUserId (e.g., "001-ORG-NSHTX9"), backend handles UUID, customUserId, and MongoDB ObjectId
- **Provider ID Format**: Frontend sends MongoDB ObjectId, backend maps to userId for booking relationships
- **Location Type Mapping**: Supports both frontend camelCase (locationType) and backend snake_case (type)
- **Payment Field Mapping**: Correct field names - link→paymentLink, tx_ref→transactionId, pricingBreakdown.totalPaymentAmount→amount
- **Data Storage**: Payment-processed bookings stored in Orders collection with serviceBooking data

---

## 🛠️ Troubleshooting

### **"No service providers available" Issue**

**Problem**: The service provider dropdown shows "no service providers available" even when providers exist.

**Root Cause**: The endpoint was using incorrect filtering logic that checked for `provider.isActive` instead of the correct field `provider.isAvailable`.

**Solution Applied**:

- Fixed the controller to use `findAvailableProviders()` repository method
- This method properly filters by `status: 'active'` AND `isAvailable: true`
- Added debugging logs to track provider filtering process

**Verification Steps**:

1. Check that service providers have `status: 'active'`
2. Verify providers have `isAvailable: true`
3. Confirm providers belong to the correct `organizationId`
4. Check server logs for detailed filtering information

### **Common Issues**

| Issue                     | Cause               | Solution                                               |
| ------------------------- | ------------------- | ------------------------------------------------------ |
| Empty provider list       | No active providers | Create service providers via admin panel               |
| "Unknown Provider" names  | Missing user data   | Verify userId links to valid User records              |
| 403 Forbidden             | Invalid admin token | Check JWT token and permissions                        |
| 404 Service not found     | Invalid serviceId   | Verify service exists in organization gallery          |
| Customer not found        | Wrong ID format     | Use customUserId format (e.g., "001-ORG-NSHTX9")       |
| Provider assignment fails | Wrong provider ID   | Use MongoDB ObjectId format                            |
| Location validation fails | Wrong field names   | Use 'type' field or map 'locationType'                 |
| Payment link missing      | Field mapping error | Check 'link' field in order service response           |
| Bookings not visible      | Wrong collection    | Check Orders collection for payment-processed bookings |

### **Customer Lookup Issues**

**Problem**: "Customer not found" errors when using existing customers.

**Root Cause**: Frontend sends customUserId (human-readable format like "001-ORG-NSHTX9") but backend was only looking for UUID format.

**Solution Applied**:

- Updated `MongoUserRepository.findById()` to handle customUserId, UUID, and MongoDB ObjectId formats
- Added fallback logic to search by multiple ID formats
- Enhanced error logging for customer lookup debugging

**Verification Steps**:

1. Ensure customUserId is in correct format (e.g., "001-ORG-NSHTX9")
2. Verify customer belongs to admin's organization
3. Check that customer status is 'active' or 'pending'
4. Review server logs for detailed lookup process

### **Provider Assignment Errors**

**Problem**: "Service provider not found" when assigning providers to bookings.

**Root Cause**: Frontend sends MongoDB ObjectId but backend was expecting different ID format.

**Solution Applied**:

- Updated `ServiceProviderRepository.findById()` to handle MongoDB ObjectId format
- Enhanced provider lookup to support multiple ID formats
- Fixed provider assignment to use correct userId mapping

**Verification Steps**:

1. Verify serviceProviderId is valid MongoDB ObjectId
2. Check provider belongs to admin's organization
3. Confirm provider status is 'active' and isAvailable is true
4. Review assignment logs for detailed process

### **Location Validation Failures**

**Problem**: "Invalid location type" errors during booking creation.

**Root Cause**: Frontend sends camelCase field names (locationType) but backend expects snake_case (type).

**Solution Applied**:

- Added location type mapping to handle both camelCase and snake_case
- Enhanced validation to accept both field name formats
- Normalized location objects before processing

**Verification Steps**:

1. Check location object has either 'type' or 'locationType' field
2. Verify location type is one of: merchantLocation, customerAddress, newAddress, whatsappLocation
3. Ensure required fields are provided for each location type
4. Review validation logs for detailed error information

### **Payment Integration Issues**

**Problem**: Payment links not generated or incorrect payment amounts.

**Root Cause**: Field mapping issues between order service response and admin booking controller.

**Solution Applied**:

- Fixed field mapping: link→paymentLink, tx_ref→transactionId
- Corrected amount calculation from pricingBreakdown.totalPaymentAmount
- Enhanced payment response structure with complete pricing breakdown

**Verification Steps**:

1. Check payment response contains 'link' field (not 'paymentLink')
2. Verify transaction reference format: 'tx_ref' field
3. Confirm amount calculation includes all persons and sub-services
4. Review payment logs for detailed processing information

### **Booking Retrieval Problems**

**Problem**: Admin bookings not showing up in booking list.

**Root Cause**: Admin bookings with payment processing are stored in Orders collection, not Bookings collection.

**Solution Applied**:

- Updated `getAdminBookings()` to fetch from Orders collection using `getServiceBookings()`
- Enhanced booking formatting to include complete order and service booking data
- Added proper filtering by organization and booking status

**Verification Steps**:

1. Check Orders collection for service bookings with organizationId
2. Verify serviceBooking data structure within orders
3. Confirm booking status mapping between order status and booking status
4. Review booking retrieval logs for detailed process

### **API Testing Tips**

1. **Use Correct ID Formats**:
   - Customer ID: Use customUserId ("001-ORG-NSHTX9")
   - Provider ID: Use MongoDB ObjectId ("67890abcdef1234567890123")
   - Service ID: Use gallery item ID

2. **Location Object Structure**:

   ```json
   {
     "type": "new_address", // or "locationType"
     "address": "Full address string"
   }
   ```

3. **Guest Booking Format**:

   ```json
   {
     "name": "Guest Name",
     "firstName": "Guest",
     "lastName": "Name",
     "email": "guest@example.com",
     "slotDateTime": "2024-01-15T10:00:00.000Z",
     "notes": "Optional notes"
   }
   ```

4. **Payment Verification**:
   - Use transaction ID from booking creation response
   - Call `/api/orders/public/verify` endpoint
   - Check Orders collection for updated booking status

### **Debug Mode**

The service provider endpoint includes detailed console logging:

- Provider count from repository
- Individual provider availability status
- User data lookup results
- Final formatted provider count

Check server logs when troubleshooting provider selection issues.

---

This Admin Booking Flow provides a comprehensive solution that mirrors the existing user booking experience while adding powerful admin capabilities for customer selection, provider assignment, and payment control. The implementation maintains consistency with the existing codebase while providing the flexibility needed for administrative booking management.
