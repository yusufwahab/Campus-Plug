# Customer Booking Flow Documentation

A comprehensive guide to the 5-step customer booking flow with all endpoints, payloads, and implementation details.

## 🎯 Overview

The customer booking system follows a **5-step Calendly-style flow** that allows customers to book services with payment processing. Each step is a separate screen with dedicated API endpoints.

### **Flow Summary**

```
Step 1: Select a Day (Calendar View)
    ↓
Step 2: Select a Time (Available Slots)
    ↓
Step 3: Enter Details (Customer Info + Guests)
    ↓
Step 4: Select Location (Service Location)
    ↓
Step 5: Confirm & Schedule (Payment Processing)
```

---

## 📅 Step 1: Select a Day

**Purpose**: Customer sees monthly calendar view and selects an available day.

### **Endpoint**: Get Available Days

```http
GET /api/orders/public/available-days
```

### **Query Parameters**

| Parameter        | Type   | Required | Description                    |
| ---------------- | ------ | -------- | ------------------------------ |
| `organizationId` | string | ✅       | Organization ID                |
| `month`          | number | ✅       | Month (1-12)                   |
| `year`           | number | ✅       | Year (e.g., 2024)              |
| `serviceId`      | string | ❌       | Specific service ID (optional) |

### **Request Example**

```javascript
GET /api/orders/public/available-days?organizationId=org_123&month=1&year=2024&serviceId=service_456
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

### **Frontend Implementation**

- Display calendar with highlighted available days
- Grey out unavailable days
- Customer taps available day to proceed to Step 2

---

## ⏰ Step 2: Select a Time

**Purpose**: Customer sees available time slots for selected day and picks a time.

### **Endpoint**: Get Available Slots

```http
GET /api/orders/public/available-slots
```

### **Query Parameters**

| Parameter        | Type   | Required | Description                    |
| ---------------- | ------ | -------- | ------------------------------ |
| `organizationId` | string | ✅       | Organization ID                |
| `date`           | string | ✅       | Selected date (YYYY-MM-DD)     |
| `serviceId`      | string | ❌       | Specific service ID (optional) |

### **Request Example**

```javascript
GET /api/orders/public/available-slots?organizationId=org_123&date=2024-01-15&serviceId=service_456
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
      },
      {
        "datetime": "2024-01-15T14:00:00.000Z",
        "time": "14:00",
        "displayTime": "2:00 PM"
      }
    ],
    "total": 3
  },
  "message": "Found 3 available time slots"
}
```

### **Frontend Implementation**

- Display time slots with duration (e.g., "9:00 AM — 30 min")
- Hide slots with zero remaining providers
- Show confirmation split-button when slot selected
- Customer taps "Next" to proceed to Step 3

---

## 👤 Step 3: Enter Details

**Purpose**: Customer enters personal information and optionally adds guests.

### **No API Endpoint Required**

This step is purely frontend form collection. Data is stored locally until Step 5.

### **Form Fields**

#### **Primary Customer**

| Field   | Type   | Required | Auto-fill    | Notes                     |
| ------- | ------ | -------- | ------------ | ------------------------- |
| `name`  | string | ✅       | From profile | Editable                  |
| `email` | string | ✅       | From profile | Editable                  |
| `phone` | string | ✅       | From profile | Editable                  |
| `notes` | string | ❌       | -            | Instructions for provider |

#### **Guest Booking (Optional)**

When "Add Guests" is tapped, customer can add multiple guests:

| Field           | Type   | Required | Notes                      |
| --------------- | ------ | -------- | -------------------------- |
| `guestName`     | string | ✅       | First + Last name          |
| `guestEmail`    | string | ❌       | Optional for notifications |
| `guestTimeSlot` | string | ✅       | Independent slot selection |

### **Guest Booking Rules**

- Each guest selects their own time slot
- Guests can choose different time slots than primary customer
- Each guest booking decrements slot counter by 1
- Multiple guests supported (limited by available slots)

### **Example Data Structure**

```javascript
// Data collected in Step 3 (stored locally)
const bookingDetails = {
  primaryCustomer: {
    name: "John Doe",
    email: "john@example.com",
    phone: "+1234567890",
    notes: "Please prepare measurement tools",
  },
  guests: [
    {
      name: "Jane Doe",
      email: "jane@example.com",
      selectedSlot: "2024-01-15T10:00:00.000Z",
    },
    {
      name: "Bob Smith",
      email: "", // Optional
      selectedSlot: "2024-01-15T09:00:00.000Z",
    },
  ],
};
```

### **Frontend Implementation**

- Auto-fill name/email from customer profile
- Show "Add Guests" button to open guest sub-form
- For each guest, show time slot selection dropdown
- Validate required fields before proceeding to Step 4

---

## 📍 Step 4: Select Location

**Purpose**: Customer selects where the service will be provided.

### **Endpoint 1**: Get Location Options

```http
GET /api/orders/public/location-options
```

### **Query Parameters**

| Parameter        | Type   | Required | Description           |
| ---------------- | ------ | -------- | --------------------- |
| `organizationId` | string | ✅       | Organization ID       |
| `serviceId`      | string | ❌       | Service ID (optional) |

### **Request Example**

```javascript
GET /api/orders/public/location-options?organizationId=org_123&serviceId=service_456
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
        "label": "My registered address",
        "description": "Uses your saved address from profile",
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
POST /api/orders/public/validate-location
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

**Error Response (No Saved Address):**

```json
{
  "success": false,
  "message": "No saved address found in your profile. Please use 'New address' option to enter your address.",
  "suggestion": "Use 'New address' option"
}
```

**Error Response (Invalid WhatsApp URL):**

```json
{
  "success": false,
  "message": "Invalid WhatsApp location URL. Please provide a valid Google Maps link."
}
```

### **Location Types**

#### **1. Merchant's Registered Location**

- Uses organization's stored address
- No additional input required
- Default option

#### **2. My Registered Address**

- Uses customer's profile address
- **Validation**: Checks if customer has saved address
- **Error Handling**: If no saved address found:
  - Returns error: "No saved address found in your profile. Please use 'New address' option to enter your address."
  - Suggests using "New address" option instead
- Requires customer to be logged in

#### **3. New Address**

- Customer enters custom address
- Free text input field
- Address validation performed

#### **4. WhatsApp Location Link**

- Customer pastes WhatsApp shared location URL
- URL format validation (Google Maps links)
- Supports location sharing from mobile

### **Frontend Implementation**

- Display 4 radio button options
- Show input fields based on selection
- Validate input before proceeding to Step 5
- Call validation endpoint to confirm location

---

## ✅ Step 5: Confirm & Schedule

**Purpose**: Customer reviews booking summary and completes payment.

### **Endpoint 1**: Create Booking Order (Payment Initiation)

```http
POST /api/orders/public/initiate
```

### **Request Body**

```json
{
  "serviceId": "gallery_item_123",
  "productId": "gallery_item_123",
  "productName": "Body Measurement Service",
  "productPrice": 15000,
  "upfrontAmount": 7500,
  "customerName": "John Doe",
  "customerEmail": "john@example.com",
  "customerPhone": "+1234567890",
  "paymentType": "upfront",
  "itemType": "service",
  "organizationId": "org_123",
  "organizationName": "Vestradat Tailoring",

  "bookingDate": "2024-01-15",
  "bookingTime": "09:00",
  "bookingDuration": 30,
  "bookingNotes": "Please prepare measurement tools",

  "bookingLocation": {
    "type": "new_address",
    "address": "456 Customer Street, Abuja, Nigeria"
  },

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

  "selectedSubServices": []
}
```

### **Request Fields**

#### **Service Information**

| Field              | Type   | Required | Description         |
| ------------------ | ------ | -------- | ------------------- |
| `serviceId`        | string | ✅       | Gallery item ID     |
| `productId`        | string | ✅       | Same as serviceId   |
| `productName`      | string | ✅       | Service name        |
| `productPrice`     | number | ✅       | Total service price |
| `itemType`         | string | ✅       | Must be "service"   |
| `organizationId`   | string | ✅       | Organization ID     |
| `organizationName` | string | ✅       | Organization name   |

#### **Payment Information**

| Field           | Type   | Required | Description                          |
| --------------- | ------ | -------- | ------------------------------------ |
| `paymentType`   | string | ✅       | "upfront", "full", or "remaining"    |
| `upfrontAmount` | number | ❌       | Required if paymentType is "upfront" |

#### **Customer Information**

| Field           | Type   | Required | Description            |
| --------------- | ------ | -------- | ---------------------- |
| `customerName`  | string | ✅       | Primary customer name  |
| `customerEmail` | string | ✅       | Primary customer email |
| `customerPhone` | string | ✅       | Primary customer phone |

#### **Booking Information**

| Field             | Type   | Required | Description                |
| ----------------- | ------ | -------- | -------------------------- |
| `bookingDate`     | string | ✅       | Selected date (YYYY-MM-DD) |
| `bookingTime`     | string | ✅       | Selected time (HH:mm)      |
| `bookingDuration` | number | ✅       | Duration in minutes        |
| `bookingNotes`    | string | ❌       | Customer instructions      |

#### **Location Information**

| Field                                 | Type   | Required | Description                      |
| ------------------------------------- | ------ | -------- | -------------------------------- |
| `bookingLocation.type`                | string | ✅       | Location type                    |
| `bookingLocation.address`             | string | ❌       | Required for "new_address"       |
| `bookingLocation.whatsappLocationUrl` | string | ❌       | Required for "whatsapp_location" |

#### **Booking Persons**

| Field                             | Type    | Required | Description                              |
| --------------------------------- | ------- | -------- | ---------------------------------------- |
| `bookedForPersons`                | array   | ✅       | Array of all persons (customer + guests) |
| `bookedForPersons[].name`         | string  | ✅       | Person's full name                       |
| `bookedForPersons[].email`        | string  | ❌       | Person's email (optional for guests)     |
| `bookedForPersons[].slotDateTime` | string  | ✅       | Selected time slot (ISO format)          |
| `bookedForPersons[].isMainBooker` | boolean | ✅       | true for primary customer                |

### **Response**

```json
{
  "success": true,
  "data": {
    "orderId": "order_789",
    "paymentLink": "https://checkout.flutterwave.com/v3/hosted/pay/abc123",
    "transactionId": "tx_456",
    "amount": 7500,
    "paymentType": "upfront",
    "expiresAt": "2024-01-15T10:30:00.000Z"
  },
  "message": "Payment initialized successfully"
}
```

### **Endpoint 2**: Verify Payment

```http
POST /api/orders/public/verify
```

### **Request Body**

```json
{
  "transactionId": "tx_456"
}
```

### **Response**

```json
{
  "success": true,
  "data": {
    "order": {
      "id": "order_789",
      "orderStatus": "partially_paid",
      "paymentStatus": "upfront_paid",
      "totalAmount": 15000,
      "paidAmount": 7500,
      "remainingAmount": 7500,
      "bookingDetails": {
        "bookingDate": "2024-01-15",
        "bookingTime": "09:00",
        "location": {
          "type": "new_address",
          "address": "456 Customer Street, Abuja, Nigeria"
        },
        "bookedPersons": [
          {
            "name": "John Doe",
            "email": "john@example.com",
            "slotDateTime": "2024-01-15T09:00:00.000Z",
            "bookingStatus": "confirmed"
          },
          {
            "name": "Jane Doe",
            "email": "jane@example.com",
            "slotDateTime": "2024-01-15T10:00:00.000Z",
            "bookingStatus": "confirmed"
          }
        ]
      },
      "createdAt": "2024-01-15T08:30:00.000Z"
    }
  },
  "message": "Payment verified successfully"
}
```

---

## 🔄 Complete Flow Implementation

### **Frontend Flow Example**

```javascript
// Step 1: Get available days
const availableDays = await fetch('/api/orders/public/available-days?organizationId=org_123&month=1&year=2024');

// Step 2: Get available slots for selected day
const availableSlots = await fetch('/api/orders/public/available-slots?organizationId=org_123&date=2024-01-15');

// Step 3: Collect customer details (no API call)
const customerDetails = {
  name: "John Doe",
  email: "john@example.com",
  phone: "+1234567890",
  notes: "Special instructions",
  guests: [...]
};

// Step 4: Get location options
const locationOptions = await fetch('/api/orders/public/location-options?organizationId=org_123');

// Step 4: Validate location selection
const locationValidation = await fetch('/api/orders/public/validate-location', {
  method: 'POST',
  body: JSON.stringify({
    locationType: 'new_address',
    address: '456 Customer Street'
  })
});

// Step 5: Create booking order
const bookingOrder = await fetch('/api/orders/public/initiate', {
  method: 'POST',
  body: JSON.stringify({
    serviceId: 'service_123',
    paymentType: 'upfront',
    bookingDate: '2024-01-15',
    bookingTime: '09:00',
    bookingLocation: { type: 'new_address', address: '456 Customer Street' },
    bookedForPersons: [...],
    // ... all other fields
  })
});

// Redirect to payment
window.location.href = bookingOrder.data.paymentLink;

// Step 5: Verify payment (after redirect back)
const verification = await fetch('/api/orders/public/verify', {
  method: 'POST',
  body: JSON.stringify({
    transactionId: 'tx_456'
  })
});
```

---

## 🎯 Payment Types

### **1. Upfront Payment (Partial)**

- Customer pays percentage upfront
- Remaining amount due at service time
- `paymentType: "upfront"`
- Requires `upfrontAmount` field

### **2. Full Payment**

- Customer pays complete amount upfront
- No remaining balance
- `paymentType: "full"`
- `upfrontAmount` equals `productPrice`

### **3. Remaining Payment**

- For customers with existing partial payments
- Pays outstanding balance
- `paymentType: "remaining"`
- Used for completing partial payments

---

## 📧 Automated Notifications

### **After Successful Booking**

1. **Customer Confirmation Email**
   - Booking details and summary
   - Service provider contact info
   - Payment receipt

2. **Guest Notification Emails**
   - Individual booking confirmations
   - Service details and location

3. **Service Provider Task Notification**
   - New booking assignment
   - Customer contact details
   - Service location and notes

---

## 🔒 Security & Validation

### **Booking Validation**

- Slot availability checked before payment
- Concurrent provider limits enforced
- Location format validation
- Guest booking limits respected

### **Payment Security**

- Flutterwave secure payment processing
- Transaction verification required
- Payment status tracking
- Automatic booking creation only after verified payment

### **Data Protection**

- Customer information encrypted
- Payment details not stored locally
- Secure API endpoints
- Organization data isolation

---

## 🚨 Error Handling

### **Common Error Responses**

#### **Slot Unavailable**

```json
{
  "success": false,
  "message": "Selected time slot is no longer available"
}
```

#### **Invalid Location**

```json
{
  "success": false,
  "message": "Invalid WhatsApp location URL. Please provide a valid Google Maps link."
}
```

#### **Payment Failed**

```json
{
  "success": false,
  "message": "Payment verification failed. Please try again."
}
```

#### **Booking Conflict**

```json
{
  "success": false,
  "message": "One or more selected time slots are no longer available"
}
```

---

## 📊 System Behavior

### **Slot Counter Management**

- Each booking decrements slot counter by 1
- Multiple guests decrement multiple slots
- Failed payments don't affect counters
- Cancelled bookings restore counters

### **Booking Status Flow**

```
Payment Initiated → Payment Verified → Booking Confirmed → Service Provider Notified
```

### **Multi-Person Booking Logic**

- Primary customer + guests = separate booking records
- Each person gets individual time slot
- All persons must have valid slots for booking to proceed
- Individual booking status tracking per person

---

This documentation provides complete implementation details for the 5-step customer booking flow with all necessary endpoints, payloads, and business logic explanations.
