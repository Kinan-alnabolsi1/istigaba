<?php

// Arabic API error messages (default locale). Keys are the contract error codes.
return [
    'payload_too_large' => 'يتجاوز حجم بيانات البلاغ الحد المسموح به للطلب.',
    'malformed_request' => 'تعذّر فهم الطلب.',
    'unauthenticated' => 'انتهت الجلسة. يرجى تسجيل الدخول مجدداً.',
    'forbidden' => 'لا تملك صلاحية تنفيذ هذا الإجراء.',
    'not_found' => 'العنصر المطلوب غير موجود.',
    'invalid_state_transition' => 'لا يمكن تنفيذ هذا الإجراء في الحالة الحالية.',
    'validation_failed' => 'يرجى مراجعة الحقول المدخلة.',
    'rate_limited' => 'طلبات كثيرة. يرجى المحاولة بعد قليل.',
    'internal_error' => 'حدث خطأ غير متوقع. يرجى المحاولة لاحقاً.',
    'ai_component_unavailable' => 'المساعد الذكي غير متاح حالياً. يمكنك تقديم بلاغ يدوي.',
    'invalid_credentials' => 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    'account_locked' => 'محاولات دخول فاشلة كثيرة. يرجى المحاولة لاحقاً.',
    'account_deactivated' => 'هذا الحساب معطّل. يرجى التواصل مع مدير النظام.',
    'account_not_allowed_for_application' => 'لا يمكن استخدام هذا الحساب في هذه الواجهة.',
    'email_taken' => 'هذا البريد الإلكتروني مسجّل مسبقاً.',
    'phone_taken' => 'رقم الهاتف هذا مسجّل مسبقاً.',
    'invalid_current_password' => 'كلمة المرور الحالية غير صحيحة.',
    'location_consent_required' => 'يجب السماح بمشاركة الموقع أولاً.',
    'anonymous_sos_not_allowed' => 'لا يمكن إرسال بلاغ SOS بهوية مخفية.',
    'sos_type_not_allowed' => 'لا يمكن اختيار نوع SOS في البلاغ اليدوي.',
    'cannot_modify_self' => 'لا يمكنك تعطيل حسابك أو تغيير دورك أو وحدتك الميدانية بنفسك.',
    'report_type_taken' => 'يوجد نوع بلاغ بالاسم نفسه في هذا التصنيف.',
    'protected_report_type' => 'نوع SOS محمي: لا يمكن إعادة تسميته أو نقله إلى تصنيف آخر، ولا استخدام اسمه لنوع آخر.',
    'report_not_anonymous' => 'هذا البلاغ ليس مخفي الهوية، فلا توجد هوية مخفية لكشفها.',
];
