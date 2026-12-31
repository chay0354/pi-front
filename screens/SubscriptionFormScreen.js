import React, {useState, useRef, useMemo} from 'react';
import {
  View,
  ScrollView,
  Image,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ImageBackground,
  Alert,
  ActivityIndicator,
  Platform,
  I18nManager,
  KeyboardAvoidingView,
  PanResponder,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  AD_VIDEO_PICKER_OPTIONS,
  ensureMediaLibraryPermission,
} from '../utils/mediaLibraryPermission';
import {ensureVideoWithinLimit} from '../utils/videoDurationLimit';
import {Video, ResizeMode} from 'expo-av';
import {LinearGradient} from 'expo-linear-gradient';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useKeyboardInset} from '../utils/formKeyboardScroll';
import {Colors, Spacing, BorderRadius, FontSizes} from '../constants/styles';
import {
  getHeaderTitle,
  subscriptionTypes,
  BROKER_ACTIVITY_REGIONS,
  BROKER_SPECIALIZATIONS,
  PROFESSIONAL_SIGNUP_TYPES,
  getProfessionalSpecializationsForTypes,
} from '../utils/constant';
import {flexEnd, flexStart, hebrewTextAlign} from '../utils/rtlLayout';
import {suggestVirtualPhone} from '../utils/phoneLabels';
import {checkEmailAvailable} from '../utils/api';
import CircleImageCropModal from '../components/CircleImageCropModal';
import {FigmaCheckbox} from '../components/FigmaCheckbox';
import {directoryCardMediaFrame} from '../utils/directoryCoverFrame';
import {ProfilePictureUpload} from '../components/FormsElement/ProfilePictureUpload';
import {Title} from '../components/FormsElement/Title';

/**
 * SubscriptionFormScreen Component
 * Subscription form page with image/video upload and activity area selection
 */
const SubscriptionFormScreen = ({
  onClose,
  onNext,
  subscriptionType = subscriptionTypes.broker,
  marketerPlan = null,
  companyPlan = null,
}) => {
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  /** משווק פרויקטים reuses the company form, with marketer wording. */
  const isProjectMarketerFlow =
    subscriptionType === subscriptionTypes.projectMarketer;
  const isBusinessFlow = subscriptionType === subscriptionTypes.business;
  const isCompanyFlow =
    subscriptionType === subscriptionTypes.company ||
    isBusinessFlow ||
    isProjectMarketerFlow;
  /** Same horizontal directory crop as edit profile — brokers and professionals only. */
  const canEditHorizontalDisplay =
    subscriptionType === subscriptionTypes.broker ||
    subscriptionType === subscriptionTypes.professional;
  const orgNameLabel = isProjectMarketerFlow
    ? 'שם המשווק'
    : isBusinessFlow
      ? 'שם העסק'
      : 'שם החברה';
  const orgLogoLabel = isProjectMarketerFlow
    ? 'משווק'
    : isBusinessFlow
      ? 'עסק'
      : 'חברה';
  const companyLogoLabel = `לוגו ${orgLogoLabel}`;
  const orgWebsiteLabel = isProjectMarketerFlow
    ? 'כתובת אתר המשווק'
    : isBusinessFlow
      ? 'כתובת אתר העסק'
      : 'כתובת אתר החברה';
  /** Which uploader the pill track shows — both stay filled when you switch. */
  const [activeTab, setActiveTab] = useState('images'); // 'images' or 'video'
  const [selectedTypes, setSelectedTypes] = useState([]);
  const [selectedSpecializations, setSelectedSpecializations] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state for company
  const [companyName, setCompanyName] = useState('');
  const [contactPersonName, setContactPersonName] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [officePhone, setOfficePhone] = useState('');
  const [mobilePhone, setMobilePhone] = useState('');
  const [virtualPhone] = useState(() =>
    suggestVirtualPhone(`signup-${Date.now()}-${Math.floor(Math.random() * 1e6)}`),
  );
  const [hidePrivatePhone, setHidePrivatePhone] = useState(false);
  const [companyEmail, setCompanyEmail] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [addDescription, setAddDescription] = useState(false);

  // Form state for broker
  const [brokerageLicenseNumber, setBrokerageLicenseNumber] = useState('');
  const [brokerOfficeName, setBrokerOfficeName] = useState('');
  const [agentName, setAgentName] = useState('');
  const [dealerNumber, setDealerNumber] = useState('');
  const [phone1, setPhone1] = useState('');
  const [email, setEmail] = useState('');
  const [description, setDescription] = useState('');
  const [selectedRegions, setSelectedRegions] = useState([]);

  // Form state for professional (keep existing)
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [phone2, setPhone2] = useState('');

  // Image state (profile pic is chosen on this screen; uploaded to bucket when you press Next/Submit)
  const [profilePicture, setProfilePicture] = useState(null);
  const [companyLogo, setCompanyLogo] = useState(null);
  const [video, setVideo] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [circleCropUri, setCircleCropUri] = useState(null);
  const [circleCropVisible, setCircleCropVisible] = useState(false);
  /** 'profile' | 'logo' — which field the circle crop writes into */
  const [circleCropTarget, setCircleCropTarget] = useState('logo');
  const [profilePictureSourceUri, setProfilePictureSourceUri] = useState(null);
  const [horizontalCropUri, setHorizontalCropUri] = useState(null);
  const [horizontalCropVisible, setHorizontalCropVisible] = useState(false);
  const [directoryCover, setDirectoryCover] = useState(null);
  const [directoryVideoCrop, setDirectoryVideoCrop] = useState(null);
  const [horizontalMedia, setHorizontalMedia] = useState('image');
  const profilePictureInputRef = useRef(null);
  const profileVideoPreviewRef = useRef(null);

  /** Swipe תמונה ↔ סרטון on the pill track (row-reverse: image left, video right). */
  const mediaTabPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.1,
        onMoveShouldSetPanResponderCapture: (_, g) =>
          Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.25,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) < 16 || Math.abs(g.dx) <= Math.abs(g.dy)) return;
          setActiveTab(g.dx > 0 ? 'video' : 'images');
        },
      }),
    [],
  );

  const types = PROFESSIONAL_SIGNUP_TYPES;

  const specializationOptions = useMemo(
    () => getProfessionalSpecializationsForTypes(selectedTypes),
    [selectedTypes],
  );

  // Activity regions + תחומי התמחות for broker subscription
  const activityRegions = BROKER_ACTIVITY_REGIONS;
  const brokerSpecializations = BROKER_SPECIALIZATIONS;

  const toggleType = type => {
    setSelectedTypes(prev => {
      const next = prev.includes(type) ? [] : [type];
      const validSpecs = new Set(getProfessionalSpecializationsForTypes(next));
      setSelectedSpecializations(prevSpecs =>
        prevSpecs.filter(spec => validSpecs.has(spec)),
      );
      return next;
    });
  };

  const toggleSpecialization = specialization => {
    setSelectedSpecializations(prev =>
      prev.includes(specialization)
        ? prev.filter(s => s !== specialization)
        : [...prev, specialization],
    );
  };

  const toggleRegion = region => {
    setSelectedRegions(prev =>
      prev.includes(region)
        ? prev.filter(r => r !== region)
        : [...prev, region],
    );
  };

  const buildPickedImageFile = (asset, namePrefix = 'photo') => ({
    uri: asset.uri,
    type: asset.type || asset.mimeType || 'image/jpeg',
    name: asset.fileName || asset.filename || `${namePrefix}-${Date.now()}.jpg`,
    file: asset,
  });

  const buildPickedVideoFile = asset => ({
    uri: asset.uri,
    type: asset.type || asset.mimeType || 'video/mp4',
    name: asset.fileName || asset.filename || `video-${Date.now()}.mp4`,
    file: asset,
  });

  const buildWebPickedFile = (file, namePrefix = 'photo') => ({
    uri: URL.createObjectURL(file),
    type: file.type,
    name: file.name || `${namePrefix}-${Date.now()}.jpg`,
    file,
  });

  const openWebImagePicker = onPicked => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = e => {
      const file = e.target.files?.[0];
      if (file) {
        onPicked(buildWebPickedFile(file));
      }
    };
    input.click();
  };

  const openCircleCropper = (uri, target) => {
    if (!uri) return;
    setCircleCropTarget(target);
    setCircleCropUri(uri);
    setCircleCropVisible(true);
  };

  const handleCircleCropConfirm = result => {
    if (result?.uri) {
      const stamp = Date.now();
      const file = {
        uri: result.uri,
        type: 'image/jpeg',
        name: `${circleCropTarget === 'logo' ? 'logo' : 'profile'}-${stamp}.jpg`,
      };
      if (circleCropTarget === 'logo') {
        setCompanyLogo(file);
      } else {
        setProfilePicture(file);
      }
    }
    setCircleCropVisible(false);
    setCircleCropUri(null);
  };

  const handleCircleCropCancel = () => {
    setCircleCropVisible(false);
    setCircleCropUri(null);
  };

  const openProfilePictureCropper = uri => {
    const source = uri || profilePictureSourceUri || profilePicture?.uri;
    if (!source) return;
    if (uri && uri !== profilePictureSourceUri) {
      setProfilePictureSourceUri(uri);
      setDirectoryCover(null);
    }
    openCircleCropper(source, 'profile');
  };

  const openHorizontalCropper = uri => {
    const source = uri || profilePictureSourceUri || profilePicture?.uri;
    if (!source) return;
    setHorizontalMedia('image');
    setHorizontalCropUri(source);
    setHorizontalCropVisible(true);
  };

  const openVideoHorizontalCropper = () => {
    if (!video?.uri) return;
    setHorizontalMedia('video');
    setHorizontalCropUri(video.uri);
    setHorizontalCropVisible(true);
  };

  const pickImageForHorizontalCover = async () => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = event => {
        const file = event.target.files?.[0];
        if (!file) return;
        const uri = URL.createObjectURL(file);
        setProfilePictureSourceUri(uri);
        openHorizontalCropper(uri);
      };
      input.click();
      return;
    }
    try {
      const permitted = await ensureMediaLibraryPermission();
      if (!permitted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 1,
      });
      const uri = result.assets?.[0]?.uri;
      if (result.canceled || !uri) return;
      setProfilePictureSourceUri(uri);
      openHorizontalCropper(uri);
    } catch (error) {
      Alert.alert('שגיאה', `לא ניתן לבחור תמונה: ${error.message}`);
    }
  };

  const handleHorizontalImagePress = () => {
    const source = profilePictureSourceUri || profilePicture?.uri;
    if (!source) {
      pickImageForHorizontalCover();
      return;
    }
    // A second edit starts from the earlier result, as the card will show it.
    openHorizontalCropper(directoryCover?.uri || source);
  };

  // Same in-app circle crop as company logo — not the system square editor.
  const handleProfilePictureUpload = async () => {
    if (Platform.OS === 'web' && profilePictureInputRef.current) {
      profilePictureInputRef.current.click();
      return;
    }

    try {
      const permitted = await ensureMediaLibraryPermission();
      if (!permitted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 1,
      });

      if (!result.canceled && result.assets?.[0]) {
        openProfilePictureCropper(result.assets[0].uri);
      }
    } catch (error) {
      Alert.alert('שגיאה', `לא ניתן לבחור תמונה: ${error.message}`);
    }
  };

  const handleProfilePictureChange = event => {
    const file = event.target.files?.[0];
    if (file) {
      openProfilePictureCropper(URL.createObjectURL(file));
    }
    if (event.target) event.target.value = '';
  };

  // Pick company logo → round cropper
  const pickCompanyLogo = async () => {
    if (Platform.OS === 'web') {
      openWebImagePicker(fileObj => openCircleCropper(fileObj.uri, 'logo'));
      return;
    }

    try {
      const permitted = await ensureMediaLibraryPermission();
      if (!permitted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 1,
      });

      if (!result.canceled && result.assets?.[0]) {
        openCircleCropper(result.assets[0].uri, 'logo');
      }
    } catch (error) {
      Alert.alert('שגיאה', `לא ניתן לבחור לוגו: ${error.message}`);
    }
  };

  // Pick video
  const pickVideo = async () => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'video/*';
      input.onchange = async e => {
        const file = e.target.files?.[0];
        if (file) {
          if (!(await ensureVideoWithinLimit(file))) return;
          setDirectoryVideoCrop(null);
          setVideo({
            uri: URL.createObjectURL(file),
            type: file.type,
            name: file.name || `video-${Date.now()}.mp4`,
            file,
          });
        }
      };
      input.click();
      return;
    }

    try {
      const permitted = await ensureMediaLibraryPermission();
      if (!permitted) return;
      const result = await ImagePicker.launchImageLibraryAsync(
        AD_VIDEO_PICKER_OPTIONS,
      );

      if (!result.canceled && result.assets?.[0]) {
        if (!(await ensureVideoWithinLimit(result.assets[0]))) return;
        setDirectoryVideoCrop(null);
        setVideo(buildPickedVideoFile(result.assets[0]));
      }
    } catch (error) {
      Alert.alert('שגיאה', `לא ניתן לבחור סרטון: ${error.message}`);
    }
  };

  // Handle form submission
  const handleSubmit = async () => {
    setErrorMessage(null); // Clear previous errors

    try {
      // Validate required fields
      const missingFields = [];

      if (isCompanyFlow) {
        if (!companyLogo) missingFields.push(companyLogoLabel);
        if (!companyName) missingFields.push(orgNameLabel);
        if (!contactPersonName) missingFields.push('שם איש קשר');
        if (!companyEmail) missingFields.push('כתובת מייל');
        if (!officePhone) missingFields.push('מספר משרד ישיר');
        if (!businessAddress.trim()) missingFields.push('כתובת חברה');
      } else if (subscriptionType === subscriptionTypes.broker) {
        if (!profilePicture) missingFields.push('תמונת פרופיל');
        if (!companyLogo) missingFields.push(companyLogoLabel);
        if (!brokerageLicenseNumber) missingFields.push('מספר רשיון תיווך');
        if (!brokerOfficeName) missingFields.push('שם משרד המתווך');
        if (!agentName) missingFields.push('שם הסוכן');
        if (!businessAddress.trim()) missingFields.push('כתובת בית העסק');
        if (!email) missingFields.push('כתובת מייל');
        if (!phone1) missingFields.push('מספר פרטי ישיר');
      } else {
        if (!profilePicture) missingFields.push('תמונת פרופיל');
        if (!companyLogo) missingFields.push(companyLogoLabel);
        if (!businessName) missingFields.push('שם העסק');
        if (!businessAddress) missingFields.push('כתובת בית העסק');
        if (!email) missingFields.push('כתובת מייל');
        if (!phone2.trim()) missingFields.push('מספר משרד ישיר');
      }

      if (missingFields.length > 0) {
        setErrorMessage(`אנא מלא את השדות הבאים: ${missingFields.join(', ')}`);
        return;
      }

      const registrationEmail = isCompanyFlow
        ? companyEmail.trim()
        : email.trim();
      const emailCheck = await checkEmailAvailable(registrationEmail);
      if (!emailCheck?.available) {
        setErrorMessage(
          emailCheck?.error ||
            'כתובת המייל כבר רשומה במערכת. התחבר עם המייל הקיים או השתמש במייל אחר.',
        );
        return;
      }

      setIsSubmitting(true);

      // Prepare form data
      const formData = {
        subscriptionType,
        virtualPhone: virtualPhone.trim(),
        hidePrivatePhone,
        ...(isCompanyFlow
          ? {
              businessName: companyName,
              contactPersonName,
              companyId,
              officePhone,
              mobilePhone,
              email: companyEmail,
              companyWebsite,
              businessAddress: businessAddress.trim(),
              description: addDescription ? description : null,
              ...(isProjectMarketerFlow && marketerPlan
                ? {marketerPlan}
                : null),
              ...(!isProjectMarketerFlow && companyPlan
                ? {companyPlan}
                : null),
            }
          : subscriptionType === subscriptionTypes.broker
            ? {
                // Broker subscription
                name: agentName, // Backend expects 'name' for broker/professional
                brokerageLicenseNumber,
                brokerOfficeName,
                agentName,
                businessAddress: businessAddress.trim(),
                dealerNumber,
                phone: phone1,
                email,
                companyWebsite: companyWebsite.trim(),
                description,
                specializations: selectedSpecializations,
                activityRegions: selectedRegions,
              }
            : {
                // Professional subscription (keep existing)
                name: businessName,
                businessName,
                businessAddress,
                dealerNumber,
                phone: phone1,
                phone2,
                officePhone: phone2.trim() || undefined,
                email,
                companyWebsite: companyWebsite.trim(),
                description,
                types: selectedTypes,
                specializations: selectedSpecializations,
              }),
        agreedToTerms: true,
        // Step 2 sends the email via resend-code; never on this submit.
        deferVerificationEmail: true,
      };

      // Prepare files (profile pic / company logo → uploaded when verification continues)
      const files = {};
      const profilePicIsUrl =
        profilePicture?.uri &&
        (profilePicture.uri.startsWith('http://') ||
          profilePicture.uri.startsWith('https://'));
      const companyLogoIsUrl =
        companyLogo?.uri &&
        (companyLogo.uri.startsWith('http://') ||
          companyLogo.uri.startsWith('https://'));

      const attachCompanyLogoAsAvatar = () => {
        if (companyLogoIsUrl) {
          formData.profile_picture_url = companyLogo.uri;
          formData.company_logo_url = companyLogo.uri;
        } else if (companyLogo) {
          files.profilePicture = companyLogo;
          files.companyLogo = companyLogo;
        }
      };

      if (isCompanyFlow) {
        // Company signup has no image/video tabs — the logo is the avatar.
        attachCompanyLogoAsAvatar();
      } else {
        // Photo, logo and video are independent: the photo is the avatar
        // everywhere, the logo is only used in פרטי התקשרות, and the video
        // (when given) replaces the photo inside בעלי מקצוע בתחום הנדל״ן.
        if (profilePicIsUrl) {
          formData.profile_picture_url = profilePicture.uri;
        } else if (profilePicture) {
          files.profilePicture = profilePicture;
        }

        if (companyLogoIsUrl) {
          formData.company_logo_url = companyLogo.uri;
        } else if (companyLogo) {
          files.companyLogo = companyLogo;
        }

        if (video) files.video = video;

        if (directoryCover?.uri) {
          files.directoryCover = directoryCover;
        }

        if (video && directoryVideoCrop) {
          formData.directory_video_crop = directoryVideoCrop;
        }
      }

      const userEmail = isCompanyFlow ? companyEmail : email;
      const localProfileImage = isCompanyFlow
        ? companyLogo?.uri || null
        : profilePicture?.uri || companyLogo?.uri || null;

      // Defer API submit until step 2 "שלח קוד אימות" — avoids email on screen open.
      if (onNext) {
        onNext({
          email: userEmail,
          localProfileImage,
          pendingSubmit: {formData, files},
        });
      } else {
        console.error('onNext callback is not defined!');
      }
    } catch (error) {
      console.error('Error submitting form:', error);
      const errorMsg = error.message || 'נכשל בשליחת הטופס. אנא נסה שוב.';
      setErrorMessage(errorMsg);
      // Scroll to top to show error
      setTimeout(() => {
        // ScrollView will be scrolled to show error
      }, 100);
    } finally {
      setIsSubmitting(false);
    }
  };

  /** Broker / professional: photo + logo required; video is optional. */
  const profileMediaOk = !!profilePicture && !!companyLogo;
  const companyCanProceed =
    companyName.trim() &&
    contactPersonName.trim() &&
    officePhone.trim() &&
    companyEmail.trim() &&
    businessAddress.trim() &&
    !!companyLogo;
  const brokerCanProceed =
    brokerageLicenseNumber.trim() &&
    brokerOfficeName.trim() &&
    agentName.trim() &&
    businessAddress.trim() &&
    phone1.trim() &&
    email.trim() &&
    profileMediaOk;
  const professionalCanProceed =
    businessName.trim() &&
    businessAddress.trim() &&
    phone2.trim() &&
    email.trim() &&
    profileMediaOk;

  // Hidden in every subscription form, like the website (which never shows
  // it there). The value is still sent as before; the real virtual number is
  // shown later in the profile.
  const SHOW_VIRTUAL_PHONE_IN_SIGNUP = false;
  const renderVirtualPhoneInput = () =>
    !SHOW_VIRTUAL_PHONE_IN_SIGNUP ? null : (
    <View style={styles.companyInputGroup}>
      {renderCompanyLabel('מספר וירטואלי')}
      <TextInput
        style={[styles.input, styles.companyInput, styles.readonlyInput]}
        value={virtualPhone}
        editable={false}
        selectTextOnFocus={false}
        textAlign="right"
      />
    </View>
  );

  const renderHidePrivatePhoneToggle = () => (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => setHidePrivatePhone(v => !v)}
      style={styles.hidePhoneRow}
      accessibilityRole="checkbox"
      accessibilityState={{checked: hidePrivatePhone}}>
      <FigmaCheckbox checked={hidePrivatePhone} />
      <Text style={styles.hidePhoneText}>
        הסתרת מספר פרטי (לא יוצג בפרופיל ובמודעות)
      </Text>
    </TouchableOpacity>
  );

  const renderCompanyLabel = (label, required = false) => (
    <View style={styles.companyLabelRow}>
      {required && <Text style={styles.companyRequiredMark}>*</Text>}
      <Text style={styles.companyInputLabel}>{label}</Text>
    </View>
  );

  return (
    <>
    <ImageBackground
      source={require('../assets/subscription-background.png')}
      style={styles.container}
      resizeMode="cover">
      <View style={[styles.overlay, styles.companyOverlay]} />
      <KeyboardAvoidingView
        style={styles.scrollView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          style={styles.scrollFill}
          contentContainerStyle={[
            styles.contentContainer,
            styles.companyContentContainer,
            {
              paddingTop: insets.top,
              paddingBottom: Math.max(insets.bottom, 24) + 140 + keyboardInset,
            },
          ]}
          showsVerticalScrollIndicator={false}>
        {/* Top nav section (dark wrapper with header + wizard) */}
        <View style={styles.topNavSection}>
          <View style={styles.topNavHeader}>
            <TouchableOpacity onPress={onClose} style={styles.backButton}>
              <MaterialCommunityIcons
                name="chevron-left"
                size={24}
                color={Colors.white100}
              />
            </TouchableOpacity>
            <Text style={styles.topNavHeaderTitle}>
              {getHeaderTitle(subscriptionType)}
            </Text>
            <View style={styles.headerSpacer} />
          </View>

          <View style={styles.companyWizard}>
            <View style={styles.companyWizardStepInactive}>
              <Text style={styles.companyWizardStepInactiveText}>3</Text>
            </View>
            <View style={styles.companyWizardLine} />
            <View style={styles.companyWizardStepInactive}>
              <Text style={styles.companyWizardStepInactiveText}>2</Text>
            </View>
            <View style={styles.companyWizardLine} />
            <View style={styles.companyWizardStepActive}>
              <Text style={styles.companyWizardStepActiveText}>1</Text>
            </View>
          </View>
        </View>

        {/* Error Notice */}
        {errorMessage && (
          <View style={styles.errorNotice}>
            <Text style={styles.errorNoticeText}>{errorMessage}</Text>
            <TouchableOpacity
              onPress={() => setErrorMessage(null)}
              style={styles.errorCloseButton}>
              <Text style={styles.errorCloseText}>✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {!isCompanyFlow ? (
          <View style={styles.mediaTypeSection}>
            <Text style={styles.mediaTypeSelectorTitle}>
              בחר את סוג התצוגה של הפרופיל שלך
            </Text>
            <View
              style={styles.brokerTabContainer}
              {...mediaTabPanResponder.panHandlers}
              collapsable={false}>
              <TouchableOpacity
                style={styles.brokerTabPill}
                activeOpacity={0.9}
                onPress={() => setActiveTab('images')}>
                {activeTab === 'images' ? (
                  <LinearGradient
                    colors={['#FFE56A', '#F7C63A', '#E5A80F']}
                    locations={[0.0456, 0.5076, 0.8831]}
                    start={{x: 0.5, y: 0}}
                    end={{x: 0.5, y: 1}}
                    style={StyleSheet.absoluteFill}
                  />
                ) : null}
                <Text
                  style={[
                    styles.brokerTabPillText,
                    activeTab === 'images' && styles.brokerTabPillTextActive,
                  ]}>
                  תמונה
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.brokerTabPill}
                activeOpacity={0.9}
                onPress={() => setActiveTab('video')}>
                {activeTab === 'video' ? (
                  <LinearGradient
                    colors={['#FFE56A', '#F7C63A', '#E5A80F']}
                    locations={[0.0456, 0.5076, 0.8831]}
                    start={{x: 0.5, y: 0}}
                    end={{x: 0.5, y: 1}}
                    style={StyleSheet.absoluteFill}
                  />
                ) : null}
                <Text
                  style={[
                    styles.brokerTabPillText,
                    activeTab === 'video' && styles.brokerTabPillTextActive,
                  ]}>
                  סרטון
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {!isCompanyFlow ? (
        <View style={styles.sectionContainer}>
          {activeTab === 'images' ? (
            <ProfilePictureUpload
              mainImage={profilePicture}
              uploadProgress={{mainImage: false}}
              handleMainImageUpload={handleProfilePictureUpload}
              handleMainImageChange={handleProfilePictureChange}
              mainImageInputRef={profilePictureInputRef}
              title="תמונת פרופיל"
              required
              previewShape="circle"
              onEditExistingImage={() =>
                openProfilePictureCropper(
                  profilePictureSourceUri || profilePicture?.uri,
                )
              }
              onEditHorizontalDisplay={
                canEditHorizontalDisplay ? handleHorizontalImagePress : undefined
              }
            />
          ) : (
            <>
              <Text style={styles.brokerCardTitle}>סרטון</Text>
              {video ? (
                <View style={styles.videoPreviewContainer}>
                  <TouchableOpacity
                    activeOpacity={0.92}
                    onPress={pickVideo}
                    style={styles.videoPreviewFrame}>
                    <Video
                      ref={profileVideoPreviewRef}
                      key={video.uri}
                      source={{uri: video.uri}}
                      style={styles.videoPreviewVideo}
                      resizeMode={ResizeMode.COVER}
                      useNativeControls={false}
                      shouldPlay={false}
                      isMuted
                      isLooping={false}
                      onLoad={() => {
                        profileVideoPreviewRef.current
                          ?.setPositionAsync(0)
                          .catch(() => {});
                      }}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.videoRemoveButton}
                    onPress={() => {
                      setVideo(null);
                      setDirectoryVideoCrop(null);
                    }}
                    accessibilityLabel="הסר סרטון"
                    hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                    <MaterialCommunityIcons
                      name="close-thick"
                      size={20}
                      color={Colors.white100}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.horizontalEditChip}
                    onPress={openVideoHorizontalCropper}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel="עריכת תצוגה אופקית">
                    <MaterialCommunityIcons
                      name="crop-landscape"
                      size={16}
                      color="#FFFFFF"
                    />
                    <Text style={styles.horizontalEditChipText}>
                      עריכת תצוגה אופקית
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={pickVideo}
                  style={styles.imageUploadContainer}>
                  <View style={styles.videoUploadPlaceholder}>
                    <MaterialCommunityIcons
                      name="video-outline"
                      size={64}
                      color="rgba(255,255,255,0.4)"
                    />
                    <Text style={styles.videoUploadPlaceholderText}>
                      העלה סרטון
                    </Text>
                    <View style={styles.videoUploadButton}>
                      <Text style={styles.videoUploadButtonText}>
                        העלאת סרטון
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
        ) : null}

        <View style={styles.companyLogoWrap}>
          {/* The logo is required in every flow: say so like the other required fields. */}
          <View style={styles.companyLogoTitleRow}>
            <Title text="שדה חובה" required />
          </View>
          <TouchableOpacity
            onPress={pickCompanyLogo}
            style={styles.companyLogoTouch}>
            <View style={styles.companyLogoCircle}>
              <View style={styles.companyLogoInnerFrame}>
                {companyLogo ? (
                  <Image
                    source={{uri: companyLogo.uri}}
                    style={styles.companyLogoImageFilled}
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={styles.companyLogoPlaceholderText}>
                    לוגו{'\n'}
                    {orgLogoLabel}
                  </Text>
                )}
              </View>
            </View>
            <View style={styles.companyLogoAddBadge}>
              <MaterialCommunityIcons
                name="camera"
                size={13}
                color="#FFFFFF"
              />
            </View>
          </TouchableOpacity>
        </View>
        <View style={styles.companyDivider} />

        {!isCompanyFlow && (
          <>
            {/* Type Section - Only for professional */}
            {subscriptionType === subscriptionTypes.professional && (
              <View style={styles.professionalTagSection}>
                <Text style={styles.sectionTitle}>סוג</Text>
                <View style={styles.optionsContainer}>
                  {types.map((type, index) => (
                    <TouchableOpacity
                      key={index}
                      style={[
                        styles.optionButton,
                        selectedTypes.includes(type) &&
                          styles.optionButtonSelected,
                      ]}
                      onPress={() => toggleType(type)}>
                      <Text
                        style={[
                          styles.optionText,
                          selectedTypes.includes(type) &&
                            styles.optionTextSelected,
                        ]}>
                        {type}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Specialization Section - Only for professional */}
            {subscriptionType === subscriptionTypes.professional && (
              <View style={styles.professionalTagSection}>
                <Text style={styles.sectionTitle}>התמחות</Text>
                {selectedTypes.length === 0 ? (
                  <Text style={styles.professionalSpecializationHint}>
                    בחר סוג כדי לראות התמחויות רלוונטיות
                  </Text>
                ) : (
                  <View style={styles.optionsContainer}>
                    {specializationOptions.map((specialization, index) => (
                      <TouchableOpacity
                        key={index}
                        style={[
                          styles.optionButton,
                          selectedSpecializations.includes(specialization) &&
                            styles.optionButtonSelected,
                        ]}
                        onPress={() => toggleSpecialization(specialization)}>
                        <Text
                          style={[
                            styles.optionText,
                            selectedSpecializations.includes(specialization) &&
                              styles.optionTextSelected,
                          ]}>
                          {specialization}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            )}
          </>
        )}

        {/* General Details Form Section */}
        <View
          style={[
            styles.formSection,
            isCompanyFlow && styles.companyFormSection,
            subscriptionType === subscriptionTypes.broker &&
              styles.brokerFormSection,
            subscriptionType === subscriptionTypes.professional &&
              styles.professionalFormSection,
          ]}>
          {isCompanyFlow && (
            <Text style={[styles.sectionTitle, styles.companySectionTitle]}>
              פרטים כלליים
            </Text>
          )}

          {isCompanyFlow ? (
            <>
              <View style={styles.companyInputGroup}>
                {renderCompanyLabel(orgNameLabel, true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן שם מלא"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={companyName}
                  onChangeText={setCompanyName}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('שם איש קשר', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן שם איש קשר"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={contactPersonName}
                  onChangeText={setContactPersonName}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('מספר- ח.פ/עוסק/פטור')}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן מספר- ח.פ/עוסק/פטור"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={companyId}
                  onChangeText={setCompanyId}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('מספר משרד ישיר', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן מספר טלפון"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={officePhone}
                  onChangeText={setOfficePhone}
                  keyboardType="phone-pad"
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('מספר פרטי ישיר')}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן מספר נייד (אופציונאלי)"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={mobilePhone}
                  onChangeText={setMobilePhone}
                  keyboardType="phone-pad"
                  textAlign="right"
                />
              </View>

              {renderHidePrivatePhoneToggle()}
              {renderVirtualPhoneInput()}

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('כתובת מייל', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן כתובת מייל"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={companyEmail}
                  onChangeText={setCompanyEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel(orgWebsiteLabel)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן כתובת אתר (אופציונלי)"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={companyWebsite}
                  onChangeText={setCompanyWebsite}
                  keyboardType="url"
                  autoCapitalize="none"
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('כתובת חברה', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן כתובת חברה"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={businessAddress}
                  onChangeText={setBusinessAddress}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyDescriptionOption}>
                <TouchableOpacity
                  onPress={() => setAddDescription(!addDescription)}
                  style={[
                    styles.companyDescriptionCheckbox,
                    addDescription && styles.companyDescriptionCheckboxChecked,
                  ]}>
                  {addDescription && (
                    <MaterialCommunityIcons
                      name="check"
                      size={14}
                      color={Colors.yellowIcons}
                    />
                  )}
                </TouchableOpacity>
                <Text style={styles.companyDescriptionLabel}>הוסף תיאור</Text>
              </View>

              {addDescription && (
                <View style={styles.inputGroup}>
                  <TextInput
                    style={styles.textArea}
                    placeholder={
                      isProjectMarketerFlow
                        ? 'כתוב תיאור כללי על השירות שלך'
                        : 'כתוב תיאור כללי על החברה'
                    }
                    placeholderTextColor={Colors.grey200}
                    value={description}
                    onChangeText={setDescription}
                    multiline
                    numberOfLines={4}
                    textAlign="right"
                  />
                </View>
              )}
            </>
          ) : subscriptionType === subscriptionTypes.broker ? (
            <>
              {/* Specializations Section - Only for broker, above אזור פעילות */}
              <View style={styles.brokerSection}>
                <Text style={styles.brokerSectionTitle}>תחומי התמחות</Text>
                <View style={styles.brokerChipsContainer}>
                  {brokerSpecializations.map((specialization, index) => (
                    <TouchableOpacity
                      key={index}
                      style={[
                        styles.brokerChip,
                        selectedSpecializations.includes(specialization) &&
                          styles.brokerChipSelected,
                      ]}
                      onPress={() => toggleSpecialization(specialization)}>
                      <Text
                        style={[
                          styles.brokerChipText,
                          selectedSpecializations.includes(specialization) &&
                            styles.brokerChipTextSelected,
                        ]}>
                        {specialization}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Activity Area Section - Only for broker */}
              <View style={styles.brokerSection}>
                <Text style={styles.brokerSectionTitle}>אזור פעילות</Text>
                <View style={styles.brokerChipsContainer}>
                  {activityRegions.map((region, index) => (
                    <TouchableOpacity
                      key={index}
                      style={[
                        styles.brokerChip,
                        selectedRegions.includes(region) &&
                          styles.brokerChipSelected,
                      ]}
                      onPress={() => toggleRegion(region)}>
                      <Text
                        style={[
                          styles.brokerChipText,
                          selectedRegions.includes(region) &&
                            styles.brokerChipTextSelected,
                        ]}>
                        {region}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <View style={styles.companyDivider} />

              {/* General Details Title for Broker */}
              <Text style={[styles.sectionTitle, styles.companySectionTitle]}>
                פרטים כלליים
              </Text>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('מספר רשיון תיווך', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן מספר רישיון"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={brokerageLicenseNumber}
                  onChangeText={setBrokerageLicenseNumber}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('שם משרד המתווך', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן שם משרד"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={brokerOfficeName}
                  onChangeText={setBrokerOfficeName}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('שם הסוכן', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן שם מלא"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={agentName}
                  onChangeText={setAgentName}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('כתובת בית העסק', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן כתובת"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={businessAddress}
                  onChangeText={setBusinessAddress}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('מספר- ח.פ/עוסק/פטור')}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן מספר- ח.פ/עוסק/פטור (אופציונאלי)"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={dealerNumber}
                  onChangeText={setDealerNumber}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('מספר פרטי ישיר', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן מספר טלפון"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={phone1}
                  onChangeText={setPhone1}
                  keyboardType="phone-pad"
                  textAlign="right"
                />
              </View>

              {renderHidePrivatePhoneToggle()}
              {renderVirtualPhoneInput()}

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('כתובת מייל', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן כתובת מייל"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('כתובת אתר')}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן כתובת אתר (אופציונלי)"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={companyWebsite}
                  onChangeText={setCompanyWebsite}
                  keyboardType="url"
                  autoCapitalize="none"
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('תיאור')}
                <TextInput
                  style={[styles.companyTextArea]}
                  placeholder="כתוב תיאור כללי על השירות שלך"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  numberOfLines={4}
                  textAlign="right"
                />
              </View>
            </>
          ) : (
            <>
              <View style={styles.companyDivider} />
              <Text style={[styles.sectionTitle, styles.companySectionTitle]}>
                פרטים כלליים
              </Text>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('שם העסק', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן שם"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={businessName}
                  onChangeText={setBusinessName}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('כתובת בית העסק', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן כתובת"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={businessAddress}
                  onChangeText={setBusinessAddress}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('מספר- ח.פ/עוסק/פטור')}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן מספר- ח.פ/עוסק/פטור (אופציונאלי)"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={dealerNumber}
                  onChangeText={setDealerNumber}
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('מספר משרד ישיר', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן מספר טלפון משרד"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={phone2}
                  onChangeText={setPhone2}
                  keyboardType="phone-pad"
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('מספר פרטי ישיר')}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן מספר טלפון (אופציונאלי)"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={phone1}
                  onChangeText={setPhone1}
                  keyboardType="phone-pad"
                  textAlign="right"
                />
              </View>

              {renderHidePrivatePhoneToggle()}
              {renderVirtualPhoneInput()}

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('כתובת מייל', true)}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן כתובת מייל"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('כתובת אתר')}
                <TextInput
                  style={[styles.input, styles.companyInput]}
                  placeholder="הזן כתובת אתר (אופציונלי)"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={companyWebsite}
                  onChangeText={setCompanyWebsite}
                  keyboardType="url"
                  autoCapitalize="none"
                  textAlign="right"
                />
              </View>

              <View style={styles.companyInputGroup}>
                {renderCompanyLabel('תיאור')}
                <TextInput
                  style={[styles.companyTextArea]}
                  placeholder="כתוב תיאור כללי על השירות שלך"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  numberOfLines={4}
                  textAlign="right"
                />
              </View>
            </>
          )}

          <TouchableOpacity
            style={[
              styles.nextButton,
              styles.companyNextButton,
              isCompanyFlow &&
                !companyCanProceed &&
                styles.companyNextButtonDisabled,
              subscriptionType === subscriptionTypes.broker &&
                !brokerCanProceed &&
                styles.companyNextButtonDisabled,
              subscriptionType === subscriptionTypes.professional &&
                !professionalCanProceed &&
                styles.companyNextButtonDisabled,
              isSubmitting && styles.nextButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={
              isSubmitting ||
              (isCompanyFlow && !companyCanProceed) ||
              (subscriptionType === subscriptionTypes.broker &&
                !brokerCanProceed) ||
              (subscriptionType === subscriptionTypes.professional &&
                !professionalCanProceed)
            }>
            {isSubmitting ? (
              <ActivityIndicator color={Colors.white100} />
            ) : (
              <Text
                style={[
                  styles.nextButtonText,
                  styles.companyNextButtonText,
                  isCompanyFlow &&
                    !companyCanProceed &&
                    styles.companyNextButtonTextDisabled,
                ]}>
                הבא
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </ImageBackground>
    <CircleImageCropModal
      key={`${horizontalMedia}-${horizontalCropUri || 'closed'}`}
      visible={horizontalCropVisible}
      imageUri={horizontalCropUri}
      title="עריכת תצוגה אופקית"
      shape="rect"
      fit="cover"
      media={horizontalMedia}
      initialCrop={horizontalMedia === 'video' ? directoryVideoCrop : null}
      onUseFullImage={
        horizontalMedia === 'image' &&
        horizontalCropUri &&
        horizontalCropUri === directoryCover?.uri &&
        (profilePictureSourceUri || profilePicture?.uri)
          ? () =>
              setHorizontalCropUri(
                profilePictureSourceUri || profilePicture?.uri,
              )
          : undefined
      }
      frameWidth={directoryCardMediaFrame().width}
      frameHeight={directoryCardMediaFrame().height}
      onCancel={() => {
        setHorizontalCropVisible(false);
        setHorizontalCropUri(null);
      }}
      onConfirm={result => {
        setHorizontalCropVisible(false);
        setHorizontalCropUri(null);
        if (result?.error) {
          Alert.alert(
            'שגיאה',
            horizontalMedia === 'video'
              ? 'לא הצלחנו לערוך את הסרטון. נסו שוב.'
              : 'לא הצלחנו לחתוך את התמונה. נסו שוב.',
          );
          return;
        }
        if (horizontalMedia === 'video') {
          if (result?.crop) setDirectoryVideoCrop(result.crop);
          return;
        }
        if (result?.uri) {
          setDirectoryCover({
            uri: result.uri,
            type: 'image/jpeg',
            name: `directory-cover-${Date.now()}.jpg`,
          });
        }
      }}
    />
    <CircleImageCropModal
      visible={circleCropVisible}
      imageUri={circleCropUri}
      onCancel={handleCircleCropCancel}
      onConfirm={handleCircleCropConfirm}
      title={
        circleCropTarget === 'logo'
          ? `חתוך את לוגו ה${orgLogoLabel}`
          : 'חתוך את תמונת הפרופיל'
      }
    />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 414,
    alignSelf: 'center',
    position: 'relative',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    zIndex: 1,
  },
  companyOverlay: {
    backgroundColor: '#1e1d27',
  },
  scrollView: {
    flex: 1,
    zIndex: 2,
  },
  scrollFill: {
    flex: 1,
  },
  contentContainer: {
    flexGrow: 1,
    paddingTop: 50,
    paddingBottom: 40,
    paddingHorizontal: 24,
    gap: 24,
  },
  companyContentContainer: {
    paddingTop: 0,
    paddingHorizontal: 0,
    gap: 16,
    alignItems: 'center',
  },
  topNavSection: {
    width: '100%',
    paddingHorizontal: 24,
    paddingBottom: 20,
    backgroundColor: '#1e1d27',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 8,
    gap: 16,
  },
  topNavHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    height: 40,
  },
  topNavHeaderTitle: {
    flex: 1,
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
    color: Colors.white100,
    textAlign: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 20,
  },
  companyHeader: {
    marginBottom: 0,
    minHeight: 93,
    paddingTop: 43,
    paddingBottom: 10,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 8,
    backgroundColor: '#1e1d27',
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: flexEnd,
  },
  headerTitle: {
    fontSize: FontSizes.fs18,
    fontWeight: '600',
    color: Colors.white100,
    flex: 1,
    textAlign: 'center',
  },
  companyHeaderTitle: {
    fontFamily: 'Rubik-Regular',
    fontWeight: '400',
  },
  headerSpacer: {
    width: 40,
  },
  progressContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  progressImage: {
    width: 366,
    height: 32,
  },
  companyWizard: {
    width: '100%',
    maxWidth: 366,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 12,
  },
  companyWizardLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#4d4966',
  },
  companyWizardStepInactive: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#4d4966',
    alignItems: 'center',
    justifyContent: 'center',
  },
  companyWizardStepInactiveText: {
    color: 'rgba(210,208,220,0.6)',
    fontSize: 24,
    lineHeight: 31,
    fontFamily: 'Rubik-Medium',
  },
  companyWizardStepActive: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#F4AD39',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  companyWizardStepActiveText: {
    color: '#F4AD39',
    fontSize: 24,
    lineHeight: 31,
    fontFamily: 'Rubik-Medium',
  },
  tabContainer: {
    width: '100%',
    marginBottom: 20,
  },
  tabFullWidth: {
    width: '100%',
    height: 60,
  },
  tabImageFullWidth: {
    width: '100%',
    height: 60,
  },
  section: {
    width: '100%',
    gap: 12,
    marginBottom: 20,
  },
  sectionContainer: {
    width: '100%',
    maxWidth: 366,
    alignSelf: 'center',
    gap: 24,
    marginBottom: 4,
    backgroundColor: '#2B2A39',
    borderRadius: BorderRadius.roundCorner2XL,
    paddingHorizontal: 24,
    paddingVertical: 24,
    marginHorizontal: 24,
    overflow: 'visible',
  },
  sectionTitle: {
    fontSize: FontSizes.fs18,
    fontWeight: '600',
    color: Colors.white100,
    textAlign: 'left',
  },
  companySectionTitle: {
    width: '100%',
    color: Colors.textSecondary,
    fontFamily: 'Rubik-Regular',
    fontWeight: '400',
  },
  imageInsert: {
    width: '100%',
    height: 200,
  },
  videoPreviewContainer: {
    width: '100%',
    position: 'relative',
    alignItems: 'center',
    gap: 12,
  },
  horizontalEditChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#4D4966',
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
    marginTop: 12,
  },
  horizontalEditChipText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'Rubik-Medium',
  },
  videoPreviewFrame: {
    width: '100%',
    height: 200,
    borderRadius: BorderRadius.roundCorner2XL,
    overflow: 'hidden',
    backgroundColor: '#1a1a22',
  },
  videoPreviewVideo: {
    width: '100%',
    height: '100%',
  },
  videoRemoveButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  /** Full-bleed marketing PNGs (camera/button chrome); contain + room so nothing is cropped */
  videoUploadPlaceholder: {
    width: '100%',
    height: 234,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  videoUploadPlaceholderText: {
    fontSize: 20,
    fontFamily: 'Rubik-Regular',
    color: 'rgba(255,255,255,0.35)',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  videoUploadButton: {
    backgroundColor: '#4D4966',
    paddingHorizontal: 20.308,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 846.154,
  },
  videoUploadButtonText: {
    color: Colors.white100,
    fontSize: 18,
    lineHeight: 24,
    fontFamily: 'Rubik-Medium',
  },
  imagePlaceholder: {
    width: '47%',
    aspectRatio: 1,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.grey200,
    borderRadius: BorderRadius.roundCorner2XL,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2a2933',
  },
  companyLogoTitleRow: {
    width: '100%',
    marginBottom: 8,
  },
  companyLogoWrap: {
    width: '100%',
    alignItems: 'center',
    alignSelf: 'center',
    marginTop: 2,
    paddingHorizontal: 24,
  },
  companyLogoTouch: {
    width: 100,
    height: 100,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  companyLogoCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: '#F4AD39',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  companyLogoInnerFrame: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#2f2d43',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  companyLogoImageFilled: {
    width: '100%',
    height: '100%',
  },
  companyLogoPlaceholderText: {
    fontSize: 18,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.35)',
    textAlign: 'center',
    fontFamily: 'Rubik-Regular',
  },
  companyLogoAddBadge: {
    position: 'absolute',
    bottom: 2,
    // forceRTL flips left/right. Physical right on native and on web.
    ...(Platform.OS === 'web' ? {right: 2} : {left: 2}),
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  companyDivider: {
    height: 1,
    width: '100%',
    maxWidth: 366,
    alignSelf: 'center',
    backgroundColor: '#2e2c44',
    opacity: 0.9,
    marginBottom: 6,
  },
  optionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: flexStart,
    paddingRight: 6,
  },
  professionalTagSection: {
    width: '100%',
    maxWidth: 366,
    alignSelf: 'center',
    gap: 24,
    marginBottom: 16,
  },
  professionalSpecializationHint: {
    color: '#8C85B3',
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Rubik-Regular',
    textAlign: 'left',
  },
  optionButton: {
    paddingHorizontal: 9.286,
    height: 27.143,
    borderRadius: 35.714,
    backgroundColor: 'transparent',
    borderWidth: 0.714,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionButtonSelected: {
    backgroundColor: 'transparent',
    borderColor: '#ffc40a',
  },
  optionText: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: 'Rubik-Regular',
    color: '#ffffff',
  },
  optionTextSelected: {
    color: '#ffc40a',
    fontWeight: '600',
  },
  inputGroup: {
    width: '100%',
    gap: 8,
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '400',
    color: Colors.white100,
    textAlign: 'left',
  },
  formSection: {
    width: '100%',
    // maxWidth: 366,
    alignSelf: 'center',
    gap: 12,
    marginBottom: 20,
    paddingHorizontal: 24,
  },
  brokerFormSection: {
    gap: 28,
  },
  professionalFormSection: {
    gap: 24,
  },
  companyFormSection: {
    width: '100%',
    maxWidth: 366,
    alignSelf: 'center',
    gap: 10,
    paddingHorizontal: 0,
  },
  companyInputGroup: {
    width: '100%',
    gap: 10,
  },
  companyLabelRow: {
    flexDirection: 'row',
    justifyContent: flexStart,
    alignItems: 'center',
    gap: 2,
    paddingRight: 16,
  },
  companyRequiredMark: {
    color: '#ffc40a',
    fontSize: 14,
    letterSpacing: 0.14,
    fontFamily: 'Rubik-Regular',
    lineHeight: 14,
  },
  companyInputLabel: {
    color: Colors.textSecondary,
    fontSize: 14,
    letterSpacing: 0.14,
    fontFamily: 'Rubik-Regular',
    lineHeight: 14,
  },
  input: {
    width: '100%',
    height: 48,
    backgroundColor: '#2a2933',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.grey200,
    padding: 16,
    fontSize: 16,
    color: Colors.white100,
    textAlign: 'left',
    writingDirection: 'rtl',
  },
  companyInput: {
    height: 52,
    borderRadius: 1000,
    borderColor: '#8c85b3',
    backgroundColor: 'transparent',
    fontSize: 20,
    letterSpacing: 0.2,
    color: '#ffffff',
    fontFamily: 'Rubik-Regular',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  readonlyInput: {
    color: 'rgba(255,255,255,0.6)',
    backgroundColor: 'rgba(30,29,39,0.55)',
  },
  hidePhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: -4,
    marginBottom: 16,
  },
  hidePhoneText: {
    flex: 1,
    color: '#ffffff',
    fontSize: 15,
    fontFamily: 'Rubik-Regular',
    textAlign: hebrewTextAlign,
    writingDirection: 'rtl',
  },
  textArea: {
    width: '100%',
    minHeight: 120,
    backgroundColor: '#2a2933',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.grey200,
    padding: 16,
    fontSize: 16,
    color: Colors.white100,
    textAlign: 'left',
    textAlignVertical: 'top',
    writingDirection: 'rtl',
  },
  nextButton: {
    width: '100%',
    height: 56,
    backgroundColor: '#2B2A39',
    borderRadius: BorderRadius.roundCornerXL,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  companyNextButton: {
    height: 52,
    borderRadius: 1000,
    backgroundColor: '#4d4966',
    marginTop: 4,
    marginBottom: 40,
  },
  companyNextButtonDisabled: {
    opacity: 0.4,
  },
  nextButtonDisabled: {
    opacity: 0.6,
  },
  nextButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.white100,
  },
  companyNextButtonText: {
    fontSize: 20,
    letterSpacing: 0.2,
    fontFamily: 'Rubik-Medium',
    fontWeight: '500',
    color: '#ffffff',
  },
  companyNextButtonTextDisabled: {
    color: 'rgba(255,255,255,0.6)',
  },
  imageUploadContainer: {
    width: '100%',
    cursor: 'pointer',
  },
  uploadedImage: {
    width: '100%',
    height: 200,
    borderRadius: BorderRadius.roundCorner2XL,
  },
  checkboxFilled: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.yellowIcons,
    alignSelf: 'center',
  },
  descriptionOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  companyDescriptionOption: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: flexStart,
    gap: 8,
    marginTop: 2,
  },
  companyDescriptionLabel: {
    fontSize: 18,
    color: '#ffffff',
    fontFamily: 'Rubik-Regular',
    fontWeight: '400',
  },
  companyDescriptionCheckbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  companyDescriptionCheckboxChecked: {
    borderColor: '#F4AD39',
  },
  companyTextArea: {
    width: '100%',
    minHeight: 248,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#8c85b3',
    backgroundColor: 'transparent',
    paddingHorizontal: 16,
    paddingVertical: 18,
    color: '#ffffff',
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
    textAlign: 'left',
    textAlignVertical: 'top',
    writingDirection: 'rtl',
  },
  mediaTypeSection: {
    width: '100%',
    paddingHorizontal: 24,
    marginTop: 4,
    marginBottom: 4,
    gap: 10,
  },
  mediaTypeSelectorTitle: {
    width: '100%',
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
    color: Colors.textSecondary,
    textAlign: 'left',
  },
  brokerTabContainer: {
    width: '100%',
    maxWidth: 366,
    alignSelf: 'center',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#1e1d27',
    borderRadius: 1000,
    padding: 10,
    marginTop: 0,
    marginHorizontal: 0,
    marginBottom: 0,
  },
  brokerTabPill: {
    flex: 1,
    height: 44,
    borderRadius: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  brokerTabPillText: {
    fontSize: 20,
    fontFamily: 'Rubik-Medium',
    color: 'rgba(255,255,255,0.4)',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  brokerTabPillTextActive: {
    color: '#1e1d27',
    fontFamily: 'Rubik-Medium',
  },
  brokerCardTitle: {
    width: '100%',
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
    color: Colors.textSecondary,
    textAlign: 'left',
  },
  profileImageWrap: {
    width: '100%',
    position: 'relative',
  },
  profileImageFrame: {
    width: '100%',
    height: 234,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#1f1e2b',
  },
  profileImageFrameEmpty: {
    width: '100%',
    height: 234,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileImageEmptyContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    width: '100%',
  },
  profileImagePlaceholderText: {
    fontSize: 20,
    fontFamily: 'Rubik-Regular',
    color: 'rgba(255,255,255,0.35)',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  brokerUploadButton: {
    backgroundColor: '#4D4966',
    paddingHorizontal: 20.308,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 846.154,
  },
  brokerUploadButtonText: {
    color: Colors.white100,
    fontSize: 18,
    lineHeight: 24,
    fontFamily: 'Rubik-Medium',
  },
  profileImageFilled: {
    width: '100%',
    height: '100%',
  },
  mediaRemoveButton: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(30,29,39,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaRemoveButtonSmall: {
    position: 'absolute',
    top: 4,
    left: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(30,29,39,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  additionalImagesRows: {
    width: '100%',
    gap: 24,
  },
  additionalImageRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 24,
  },
  additionalImageWrap: {
    flex: 1,
    height: 147,
    position: 'relative',
  },
  additionalImageFrame: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#1f1e2b',
  },
  additionalImagePlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  additionalImagePlusIcon: {
    fontSize: 24,
    lineHeight: 24,
    color: Colors.white100,
    fontFamily: 'Rubik-Regular',
  },
  brokerSection: {
    width: '100%',
    gap: 24,
    marginBottom: 0,
  },
  brokerSectionTitle: {
    width: '100%',
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
    color: Colors.textSecondary,
    textAlign: 'left',
  },
  brokerChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: flexStart,
  },
  brokerChip: {
    paddingHorizontal: 9,
    height: 28,
    borderRadius: 36,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brokerChipSelected: {
    backgroundColor: 'transparent',
    borderColor: '#ffc40a',
  },
  brokerChipText: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: 'Rubik-Regular',
    color: '#ffffff',
  },
  brokerChipTextSelected: {
    color: '#ffc40a',
    fontFamily: 'Rubik-Medium',
  },
  descriptionLabel: {
    fontSize: 16,
    fontWeight: '400',
    color: Colors.white100,
    textAlign: 'left',
  },
  checkboxCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Colors.grey200,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorNotice: {
    backgroundColor: '#ff4444',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#cc0000',
  },
  errorNoticeText: {
    flex: 1,
    fontSize: 14,
    color: Colors.white100,
    textAlign: 'left',
    fontWeight: '500',
  },
  errorCloseButton: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  errorCloseText: {
    fontSize: 18,
    color: Colors.white100,
    fontWeight: 'bold',
  },
});

export default SubscriptionFormScreen;
