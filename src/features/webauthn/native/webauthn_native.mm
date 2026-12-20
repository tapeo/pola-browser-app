#import <Foundation/Foundation.h>
#import <AppKit/AppKit.h>
#import <AuthenticationServices/AuthenticationServices.h>
#import <node_api.h>

static NSData *DataFromBase64URL(NSString *value) {
  if (![value isKindOfClass:[NSString class]]) {
    return [NSData data];
  }
  NSMutableString *base64 = [value mutableCopy];
  [base64 replaceOccurrencesOfString:@"-" withString:@"+" options:0 range:NSMakeRange(0, base64.length)];
  [base64 replaceOccurrencesOfString:@"_" withString:@"/" options:0 range:NSMakeRange(0, base64.length)];
  NSUInteger remainder = base64.length % 4;
  if (remainder > 0) {
    [base64 appendString:[@"====" substringToIndex:4 - remainder]];
  }
  return [[NSData alloc] initWithBase64EncodedString:base64 options:0] ?: [NSData data];
}

static NSString *Base64URL(NSData *data) {
  NSMutableString *base64 = [[data base64EncodedStringWithOptions:0] mutableCopy];
  [base64 replaceOccurrencesOfString:@"+" withString:@"-" options:0 range:NSMakeRange(0, base64.length)];
  [base64 replaceOccurrencesOfString:@"/" withString:@"_" options:0 range:NSMakeRange(0, base64.length)];
  return [base64 stringByTrimmingCharactersInSet:[NSCharacterSet characterSetWithCharactersInString:@"="]];
}

static NSString *GetString(napi_env env, napi_value value) {
  if (!value) {
    return nil;
  }
  napi_valuetype type = napi_undefined;
  if (napi_typeof(env, value, &type) != napi_ok || type != napi_string) {
    return nil;
  }
  size_t length = 0;
  napi_get_value_string_utf8(env, value, nullptr, 0, &length);
  char *buffer = (char *)malloc(length + 1);
  if (!buffer) {
    return nil;
  }
  napi_get_value_string_utf8(env, value, buffer, length + 1, &length);
  NSString *result = [NSString stringWithUTF8String:buffer];
  free(buffer);
  return result;
}

static BOOL GetBool(napi_env env, napi_value value) {
  if (!value) {
    return NO;
  }
  bool result = false;
  if (napi_get_value_bool(env, value, &result) != napi_ok) {
    return NO;
  }
  return result != false;
}

static void *GetPointerBuffer(napi_env env, napi_value value) {
  if (!value) {
    return nullptr;
  }
  bool isBuffer = false;
  napi_is_buffer(env, value, &isBuffer);
  if (!isBuffer) {
    return nullptr;
  }
  void *data = nullptr;
  size_t length = 0;
  napi_get_buffer_info(env, value, &data, &length);
  if (!data || length < sizeof(void *)) {
    return nullptr;
  }
  return *(void **)data;
}

static NSArray<NSString *> *GetStringArray(napi_env env, napi_value value) {
  NSMutableArray<NSString *> *result = [NSMutableArray array];
  if (!value) {
    return result;
  }
  bool isArray = false;
  napi_is_array(env, value, &isArray);
  if (!isArray) {
    return result;
  }
  uint32_t length = 0;
  napi_get_array_length(env, value, &length);
  for (uint32_t i = 0; i < length; i += 1) {
    napi_value element = nullptr;
    napi_get_element(env, value, i, &element);
    NSString *string = GetString(env, element);
    if (string) {
      [result addObject:string];
    }
  }
  return result;
}

static napi_value SetString(napi_env env, napi_value object, const char *name, NSString *value) {
  napi_value stringValue = nullptr;
  napi_create_string_utf8(env, value ? value.UTF8String : "", NAPI_AUTO_LENGTH, &stringValue);
  napi_set_named_property(env, object, name, stringValue);
  return object;
}

static napi_value SetNumber(napi_env env, napi_value object, const char *name, double value) {
  napi_value numberValue = nullptr;
  napi_create_double(env, value, &numberValue);
  napi_set_named_property(env, object, name, numberValue);
  return object;
}

static NSMutableArray *gPending = nil;


static void ResolveResult(napi_env env, napi_deferred deferred, NSDictionary *result) {
  napi_value object = nullptr;
  napi_create_object(env, &object);
  for (NSString *key in result) {
    id value = result[key];
    if ([value isKindOfClass:[NSString class]]) {
      SetString(env, object, key.UTF8String, value);
    } else if ([value isKindOfClass:[NSNumber class]]) {
      SetNumber(env, object, key.UTF8String, [value doubleValue]);
    } else if ([value isKindOfClass:[NSNull class]]) {
      napi_value nullValue = nullptr;
      napi_get_null(env, &nullValue);
      napi_set_named_property(env, object, key.UTF8String, nullValue);
    }
  }
  napi_resolve_deferred(env, deferred, object);
}

@interface PolaWebAuthnDelegate : NSObject <ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding>
@property (nonatomic) napi_env env;
@property (nonatomic) napi_deferred deferred;
@property (nonatomic, copy) NSString *op;
@property (nonatomic, strong) NSWindow *window;
@property (nonatomic, strong) ASAuthorizationController *controller;
@property (nonatomic) BOOL settled;
@end

@implementation PolaWebAuthnDelegate

- (ASPresentationAnchor)presentationAnchorForAuthorizationController:(ASAuthorizationController *)controller {
  if (self.window) {
    return self.window;
  }
  return NSApp.mainWindow ?: NSApp.windows.firstObject;
}

- (void)finishWith:(NSDictionary *)result {
  if (self.settled) {
    return;
  }
  self.settled = YES;
  napi_handle_scope scope = nullptr;
  if (napi_open_handle_scope(self.env, &scope) == napi_ok) {
    ResolveResult(self.env, self.deferred, result);
    napi_close_handle_scope(self.env, scope);
  }
  [gPending removeObject:self];
}

- (void)cancel {
  [self.controller cancel];
  [self finishWith:@{@"errorCode": @1001, @"errorMessage": @"The operation was cancelled."}];
}

- (void)authorizationController:(ASAuthorizationController *)controller didCompleteWithAuthorization:(ASAuthorization *)authorization {
  id credential = authorization.credential;
  if ([self.op isEqualToString:@"create"]) {
    if ([credential conformsToProtocol:@protocol(ASAuthorizationPublicKeyCredentialRegistration)]) {
      id<ASAuthorizationPublicKeyCredentialRegistration> registration = (id<ASAuthorizationPublicKeyCredentialRegistration>)credential;
      NSMutableDictionary *result = [@{
        @"credentialId": Base64URL(registration.credentialID ?: [NSData data]),
        @"clientDataJSON": Base64URL(registration.rawClientDataJSON ?: [NSData data]),
        @"attestationObject": Base64URL(registration.rawAttestationObject ?: [NSData data]),
        @"attachment": @"platform"
      } mutableCopy];
      if ([credential isKindOfClass:[ASAuthorizationPlatformPublicKeyCredentialRegistration class]]) {
        if (@available(macOS 14.0, *)) {
          ASAuthorizationPlatformPublicKeyCredentialRegistration *platformRegistration = (ASAuthorizationPlatformPublicKeyCredentialRegistration *)credential;
          ASAuthorizationPublicKeyCredentialLargeBlobRegistrationOutput *largeBlob = platformRegistration.largeBlob;
          if (largeBlob) {
            result[@"largeBlobSupported"] = @(largeBlob.isSupported);
          }
        }
      }
      [self finishWith:result];
      return;
    }
  } else if ([credential conformsToProtocol:@protocol(ASAuthorizationPublicKeyCredentialAssertion)]) {
    id<ASAuthorizationPublicKeyCredentialAssertion> assertion = (id<ASAuthorizationPublicKeyCredentialAssertion>)credential;
    NSMutableDictionary *result = [@{
      @"credentialId": Base64URL(assertion.credentialID ?: [NSData data]),
      @"clientDataJSON": Base64URL(assertion.rawClientDataJSON ?: [NSData data]),
      @"authenticatorData": Base64URL(assertion.rawAuthenticatorData ?: [NSData data]),
      @"signature": Base64URL(assertion.signature ?: [NSData data]),
      @"userHandle": Base64URL(assertion.userID ?: [NSData data]),
      @"attachment": @"platform"
    } mutableCopy];
    if ([credential isKindOfClass:[ASAuthorizationPlatformPublicKeyCredentialAssertion class]]) {
      if (@available(macOS 14.0, *)) {
        ASAuthorizationPlatformPublicKeyCredentialAssertion *platformAssertion = (ASAuthorizationPlatformPublicKeyCredentialAssertion *)credential;
        ASAuthorizationPublicKeyCredentialLargeBlobAssertionOutput *largeBlob = platformAssertion.largeBlob;
        if (largeBlob && largeBlob.readData) {
          result[@"largeBlobRead"] = Base64URL(largeBlob.readData);
        }
      }
    }
    [self finishWith:result];
    return;
  }
  [self finishWith:@{@"errorCode": @1002, @"errorMessage": @"Invalid response"}];
}

- (void)authorizationController:(ASAuthorizationController *)controller didCompleteWithError:(NSError *)error {
  [self finishWith:@{
    @"errorCode": @(error.code),
    @"errorMessage": error.localizedDescription ?: @"Authorization error"
  }];
}

@end

static ASAuthorizationPublicKeyCredentialUserVerificationPreference UserVerificationFromString(NSString *value) {
  if ([value isEqualToString:@"required"]) {
    return ASAuthorizationPublicKeyCredentialUserVerificationPreferenceRequired;
  }
  if ([value isEqualToString:@"discouraged"]) {
    return ASAuthorizationPublicKeyCredentialUserVerificationPreferenceDiscouraged;
  }
  return ASAuthorizationPublicKeyCredentialUserVerificationPreferencePreferred;
}

static ASAuthorizationPublicKeyCredentialAttestationKind AttestationFromString(NSString *value) {
  if ([value isEqualToString:@"direct"]) {
    return ASAuthorizationPublicKeyCredentialAttestationKindDirect;
  }
  if ([value isEqualToString:@"indirect"]) {
    return ASAuthorizationPublicKeyCredentialAttestationKindIndirect;
  }
  if ([value isEqualToString:@"enterprise"]) {
    return ASAuthorizationPublicKeyCredentialAttestationKindEnterprise;
  }
  return ASAuthorizationPublicKeyCredentialAttestationKindNone;
}

static NSArray<ASAuthorizationPlatformPublicKeyCredentialDescriptor *> *BuildDescriptors(NSArray<NSString *> *credentialIds) {
  NSMutableArray<ASAuthorizationPlatformPublicKeyCredentialDescriptor *> *descriptors = [NSMutableArray array];
  for (NSString *credentialId in credentialIds) {
    NSData *data = DataFromBase64URL(credentialId);
    if (data.length > 0) {
      [descriptors addObject:[[ASAuthorizationPlatformPublicKeyCredentialDescriptor alloc] initWithCredentialID:data]];
    }
  }
  return descriptors;
}

static napi_value Perform(napi_env env, napi_callback_info info) {
  size_t argc = 1;
  napi_value argv[1];
  napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  if (argc < 1) {
    napi_throw_error(env, nullptr, "Missing options");
    return nullptr;
  }

  napi_value opValue = nullptr;
  napi_value rpIdValue = nullptr;
  napi_value challengeValue = nullptr;
  napi_value originValue = nullptr;
  napi_value topOriginValue = nullptr;
  napi_value crossOriginValue = nullptr;
  napi_value allowCredentialsValue = nullptr;
  napi_value excludeCredentialsValue = nullptr;
  napi_value userNameValue = nullptr;
  napi_value userDisplayNameValue = nullptr;
  napi_value userIdValue = nullptr;
  napi_value windowHandleValue = nullptr;
  napi_value largeBlobReadValue = nullptr;
  napi_value largeBlobSupportValue = nullptr;
  napi_value userVerificationValue = nullptr;
  napi_value attestationValue = nullptr;
  napi_get_named_property(env, argv[0], "op", &opValue);
  napi_get_named_property(env, argv[0], "rpId", &rpIdValue);
  napi_get_named_property(env, argv[0], "challenge", &challengeValue);
  napi_get_named_property(env, argv[0], "origin", &originValue);
  napi_get_named_property(env, argv[0], "topOrigin", &topOriginValue);
  napi_get_named_property(env, argv[0], "crossOrigin", &crossOriginValue);
  napi_get_named_property(env, argv[0], "allowCredentials", &allowCredentialsValue);
  napi_get_named_property(env, argv[0], "excludeCredentials", &excludeCredentialsValue);
  napi_get_named_property(env, argv[0], "userName", &userNameValue);
  napi_get_named_property(env, argv[0], "userDisplayName", &userDisplayNameValue);
  napi_get_named_property(env, argv[0], "userId", &userIdValue);
  napi_get_named_property(env, argv[0], "windowHandle", &windowHandleValue);
  napi_get_named_property(env, argv[0], "largeBlobRead", &largeBlobReadValue);
  napi_get_named_property(env, argv[0], "largeBlobSupport", &largeBlobSupportValue);
  napi_get_named_property(env, argv[0], "userVerification", &userVerificationValue);
  napi_get_named_property(env, argv[0], "attestation", &attestationValue);

  NSString *op = GetString(env, opValue) ?: @"get";
  NSString *rpId = GetString(env, rpIdValue) ?: @"";
  NSString *challengeBase64Url = GetString(env, challengeValue) ?: @"";
  NSString *origin = GetString(env, originValue) ?: @"";
  NSString *topOrigin = GetString(env, topOriginValue);
  BOOL crossOrigin = GetBool(env, crossOriginValue);
  NSArray<NSString *> *allowCredentials = GetStringArray(env, allowCredentialsValue);
  NSArray<NSString *> *excludeCredentials = GetStringArray(env, excludeCredentialsValue);
  NSString *userName = GetString(env, userNameValue) ?: @"";
  NSString *userDisplayName = GetString(env, userDisplayNameValue);
  NSString *userIdBase64Url = GetString(env, userIdValue) ?: @"";
  BOOL largeBlobRead = GetBool(env, largeBlobReadValue);
  BOOL largeBlobSupport = GetBool(env, largeBlobSupportValue);
  NSString *userVerification = GetString(env, userVerificationValue) ?: @"preferred";
  NSString *attestation = GetString(env, attestationValue) ?: @"none";
  NSView *view = (__bridge NSView *)GetPointerBuffer(env, windowHandleValue);

  if (rpId.length == 0 || origin.length == 0 || challengeBase64Url.length == 0) {
    napi_throw_error(env, nullptr, "Invalid WebAuthn request options");
    return nullptr;
  }

  if (@available(macOS 14.0, *)) {
    napi_deferred deferred = nullptr;
    napi_value promise = nullptr;
    napi_create_promise(env, &deferred, &promise);

    PolaWebAuthnDelegate *delegate = [[PolaWebAuthnDelegate alloc] init];
    delegate.env = env;
    delegate.deferred = deferred;
    delegate.op = op;
    delegate.window = view ? [view window] : nil;

    ASPublicKeyCredentialClientData *clientData =
        [[ASPublicKeyCredentialClientData alloc] initWithChallenge:DataFromBase64URL(challengeBase64Url) origin:origin];
    if (topOrigin.length > 0) {
      clientData.topOrigin = topOrigin;
    } else {
      clientData.topOrigin = nil;
    }
    clientData.crossOrigin = crossOrigin
        ? ASPublicKeyCredentialClientDataCrossOriginValueCrossOrigin
        : ASPublicKeyCredentialClientDataCrossOriginValueSameOriginWithAncestors;

    ASAuthorizationPlatformPublicKeyCredentialProvider *provider =
        [[ASAuthorizationPlatformPublicKeyCredentialProvider alloc] initWithRelyingPartyIdentifier:rpId];
    id<ASAuthorizationWebBrowserPlatformPublicKeyCredentialProvider> browserProvider =
        (id<ASAuthorizationWebBrowserPlatformPublicKeyCredentialProvider>)provider;
    ASAuthorizationRequest *request = nil;

    if ([op isEqualToString:@"create"]) {
      ASAuthorizationPlatformPublicKeyCredentialRegistrationRequest *registrationRequest =
          [browserProvider createCredentialRegistrationRequestWithClientData:clientData name:userName userID:DataFromBase64URL(userIdBase64Url)];
      registrationRequest.displayName = userDisplayName.length > 0 ? userDisplayName : nil;
      registrationRequest.userVerificationPreference = UserVerificationFromString(userVerification);
      registrationRequest.attestationPreference = AttestationFromString(attestation);
      NSArray<ASAuthorizationPlatformPublicKeyCredentialDescriptor *> *excluded = BuildDescriptors(excludeCredentials);
      if (excluded.count > 0) {
        registrationRequest.excludedCredentials = excluded;
      }
      if (largeBlobSupport) {
        registrationRequest.largeBlob = [[ASAuthorizationPublicKeyCredentialLargeBlobRegistrationInput alloc]
            initWithSupportRequirement:ASAuthorizationPublicKeyCredentialLargeBlobSupportRequirementPreferred];
      }
      request = (ASAuthorizationRequest *)registrationRequest;
    } else {
      ASAuthorizationPlatformPublicKeyCredentialAssertionRequest *assertionRequest =
          [browserProvider createCredentialAssertionRequestWithClientData:clientData];
      assertionRequest.userVerificationPreference = UserVerificationFromString(userVerification);
      if (largeBlobRead) {
        assertionRequest.largeBlob = [[ASAuthorizationPublicKeyCredentialLargeBlobAssertionInput alloc]
            initWithOperation:ASAuthorizationPublicKeyCredentialLargeBlobAssertionOperationRead];
      }
      NSArray<ASAuthorizationPlatformPublicKeyCredentialDescriptor *> *descriptors = BuildDescriptors(allowCredentials);
      if (descriptors.count > 0) {
        assertionRequest.allowedCredentials = descriptors;
      }
      request = (ASAuthorizationRequest *)assertionRequest;
    }

    ASAuthorizationController *controller = [[ASAuthorizationController alloc] initWithAuthorizationRequests:@[request]];
    controller.delegate = delegate;
    controller.presentationContextProvider = delegate;
    delegate.controller = controller;
    if (!gPending) {
      gPending = [NSMutableArray array];
    }
    [gPending addObject:delegate];
    [controller performRequests];
    return promise;
  }

  napi_throw_error(env, nullptr, "WebAuthn browser API requires macOS 14 or later");
  return nullptr;
}

static napi_value Cancel(napi_env env, napi_callback_info info) {
  (void)env;
  (void)info;
  if (gPending) {
    NSArray *pending = [gPending copy];
    for (PolaWebAuthnDelegate *delegate in pending) {
      [delegate cancel];
    }
  }
  napi_value undefinedValue = nullptr;
  napi_get_undefined(env, &undefinedValue);
  return undefinedValue;
}

static napi_value IsSupported(napi_env env, napi_callback_info info) {
  (void)info;
  BOOL supported = NO;
  if (@available(macOS 14.0, *)) {
    supported = YES;
  }
  napi_value result = nullptr;
  napi_get_boolean(env, supported, &result);
  return result;
}

static void ResolvePlatformCredentials(napi_env env, napi_deferred deferred, NSString *state, NSArray<NSString *> *ids) {
  napi_handle_scope scope = nullptr;
  if (napi_open_handle_scope(env, &scope) != napi_ok) {
    return;
  }
  napi_value result = nullptr;
  napi_create_object(env, &result);
  SetString(env, result, "state", state);
  napi_value array = nullptr;
  napi_create_array_with_length(env, ids.count, &array);
  for (NSUInteger i = 0; i < ids.count; i += 1) {
    napi_value item = nullptr;
    napi_create_string_utf8(env, ids[i].UTF8String, NAPI_AUTO_LENGTH, &item);
    napi_set_element(env, array, (uint32_t)i, item);
  }
  napi_set_named_property(env, result, "ids", array);
  napi_resolve_deferred(env, deferred, result);
  napi_close_handle_scope(env, scope);
}

static napi_value PlatformCredentialIds(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value argv[2] = {nullptr, nullptr};
  napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  NSString *rpId = argc > 0 ? GetString(env, argv[0]) : nil;
  BOOL requestAuthorization = argc > 1 ? GetBool(env, argv[1]) : NO;

  napi_deferred deferred = nullptr;
  napi_value promise = nullptr;
  napi_create_promise(env, &deferred, &promise);

  if (@available(macOS 13.3, *)) {
    if (rpId.length == 0) {
      ResolvePlatformCredentials(env, deferred, @"unsupported", @[]);
      return promise;
    }
    dispatch_async(dispatch_get_main_queue(), ^{
      ASAuthorizationWebBrowserPublicKeyCredentialManager *manager =
          [[ASAuthorizationWebBrowserPublicKeyCredentialManager alloc] init];
      void (^finish)(ASAuthorizationWebBrowserPublicKeyCredentialManagerAuthorizationState) =
          ^(ASAuthorizationWebBrowserPublicKeyCredentialManagerAuthorizationState state) {
            if (state == ASAuthorizationWebBrowserPublicKeyCredentialManagerAuthorizationStateAuthorized) {
              [manager platformCredentialsForRelyingParty:rpId
                                           completionHandler:^(NSArray<ASAuthorizationWebBrowserPlatformPublicKeyCredential *> *credentials) {
                                             NSMutableArray<NSString *> *ids = [NSMutableArray array];
                                             for (ASAuthorizationWebBrowserPlatformPublicKeyCredential *credential in credentials) {
                                               NSData *credentialId = credential.credentialID;
                                               if (credentialId.length > 0) {
                                                 [ids addObject:Base64URL(credentialId)];
                                               }
                                             }
                                             dispatch_async(dispatch_get_main_queue(), ^{
                                               ResolvePlatformCredentials(env, deferred, @"authorized", ids);
                                             });
                                           }];
              return;
            }
            NSString *stateValue = state == ASAuthorizationWebBrowserPublicKeyCredentialManagerAuthorizationStateDenied
                ? @"denied"
                : @"notDetermined";
            dispatch_async(dispatch_get_main_queue(), ^{
              ResolvePlatformCredentials(env, deferred, stateValue, @[]);
            });
          };

      ASAuthorizationWebBrowserPublicKeyCredentialManagerAuthorizationState state =
          manager.authorizationStateForPlatformCredentials;
      if (state == ASAuthorizationWebBrowserPublicKeyCredentialManagerAuthorizationStateNotDetermined && requestAuthorization) {
        [manager requestAuthorizationForPublicKeyCredentials:^(
                        ASAuthorizationWebBrowserPublicKeyCredentialManagerAuthorizationState nextState) {
          dispatch_async(dispatch_get_main_queue(), ^{
            finish(nextState);
          });
        }];
        return;
      }
      finish(state);
    });
    return promise;
  }

  ResolvePlatformCredentials(env, deferred, @"unsupported", @[]);
  return promise;
}

NAPI_MODULE_INIT() {
  napi_property_descriptor desc[] = {
    {"perform", nullptr, Perform, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"cancel", nullptr, Cancel, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"isSupported", nullptr, IsSupported, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"platformCredentialIds", nullptr, PlatformCredentialIds, nullptr, nullptr, nullptr, napi_default, nullptr}
  };
  napi_define_properties(env, exports, 4, desc);
  return exports;
}
