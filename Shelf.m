@import UIKit;
extern void SDL_StopTextInput(void);
extern void SDL_StartTextInput(void);

static NSString *DSPath(NSString *file) {
    return [[NSHomeDirectory() stringByAppendingPathComponent:@"Library"] stringByAppendingPathComponent:file];
}
static UIColor *ink(void) { return [UIColor colorWithRed:.09 green:.086 blue:.12 alpha:1]; }
static UIColor *rose(void) { return [UIColor colorWithRed:1 green:.68 blue:.76 alpha:1]; }
@interface DSShelf : UIViewController <UIDocumentPickerDelegate, UITableViewDelegate, UITableViewDataSource>
@property(nonatomic,strong) UIWindow *panel;
@property(nonatomic,strong) UITableView *table;
@property(nonatomic,strong) UILabel *note;
@property(nonatomic,strong) UIButton *baseButton;
@property(nonatomic,strong) UIButton *modButton;
@property(nonatomic,copy) NSArray *items;
@property(nonatomic,copy) NSString *kind;
@property(nonatomic) BOOL ready;
@end

@implementation DSShelf
static DSShelf *shelf;
static UIButton *typingControl;
static BOOL keyboardHidden;

+ (void)updateTypingControl:(BOOL)hidden {
    keyboardHidden=hidden;
    [typingControl setTitle:(hidden ? @" Clavier" : @" Masquer") forState:UIControlStateNormal];
    [typingControl setImage:[UIImage systemImageNamed:(hidden ? @"keyboard" : @"keyboard.chevron.compact.down")] forState:UIControlStateNormal];
    typingControl.accessibilityLabel=hidden ? @"Afficher le clavier" : @"Masquer le clavier";
}
+ (void)toggleTyping {
    if (keyboardHidden) {
        // SDL can still consider text input active after iOS dismisses the keyboard.
        SDL_StopTextInput();
        SDL_StartTextInput();
        [self updateTypingControl:NO];
    } else {
        [self updateTypingControl:YES];
        SDL_StopTextInput();
        [typingControl.window endEditing:YES];
    }
}
+ (void)keyboardChanged:(NSNotification *)event {
    [self updateTypingControl:[event.name isEqualToString:UIKeyboardWillHideNotification]];
}
+ (void)endTyping {
    [NSNotificationCenter.defaultCenter removeObserver:self name:UIKeyboardWillHideNotification object:nil];
    [NSNotificationCenter.defaultCenter removeObserver:self name:UIKeyboardWillShowNotification object:nil];
    [typingControl removeFromSuperview];
    typingControl=nil;
}
+ (void)beginTyping {
    [self endTyping];
    UIWindow *host=UIApplication.sharedApplication.keyWindow;
    if (!host) for (UIWindow *w in UIApplication.sharedApplication.windows) {
        if (!w.hidden && w.windowLevel==UIWindowLevelNormal) {host=w; break;}
    }
    if (!host) return;
    typingControl=[UIButton buttonWithType:UIButtonTypeSystem];
    typingControl.backgroundColor=[ink() colorWithAlphaComponent:.94];
    typingControl.tintColor=rose();
    typingControl.layer.cornerRadius=16;
    typingControl.titleLabel.font=[UIFont boldSystemFontOfSize:15];
    typingControl.translatesAutoresizingMaskIntoConstraints=NO;
    [typingControl addTarget:self action:@selector(toggleTyping) forControlEvents:UIControlEventTouchUpInside];
    [host addSubview:typingControl];
    [NSLayoutConstraint activateConstraints:@[
        [typingControl.topAnchor constraintEqualToAnchor:host.safeAreaLayoutGuide.topAnchor constant:6],
        [typingControl.trailingAnchor constraintEqualToAnchor:host.safeAreaLayoutGuide.trailingAnchor constant:-8],
        [typingControl.widthAnchor constraintEqualToConstant:122],
        [typingControl.heightAnchor constraintEqualToConstant:44]
    ]];
    [self updateTypingControl:NO];
    for (NSString *name in @[UIKeyboardWillHideNotification,UIKeyboardWillShowNotification])
        [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(keyboardChanged:) name:name object:nil];
}

+ (void)nextAction {
    if (!shelf) {
        shelf=[DSShelf new];
        UIWindowScene *scene=nil;
        for (UIScene *candidate in UIApplication.sharedApplication.connectedScenes)
            if ([candidate isKindOfClass:UIWindowScene.class]) { scene=(UIWindowScene *)candidate; break; }
        shelf.panel=scene ? [[UIWindow alloc] initWithWindowScene:scene] : [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
        shelf.panel.rootViewController=shelf;
        shelf.panel.windowLevel=UIWindowLevelNormal+1;
        [shelf.panel makeKeyAndVisible];
    }
    [shelf loadViewIfNeeded];
    shelf.ready=NO;
    shelf.view.userInteractionEnabled=YES;
    NSData *data=[NSData dataWithContentsOfFile:DSPath(@"shelf.json")];
    NSDictionary *state=data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
    shelf.items=state[@"items"] ?: @[];
    shelf.note.text=state[@"message"];
    shelf.modButton.enabled=[state[@"base"] boolValue];
    shelf.baseButton.enabled=!shelf.modButton.enabled;
    [shelf.baseButton setTitle:(shelf.modButton.enabled ? @"✓  DDLC installé" : @"Importer DDLC") forState:UIControlStateNormal];
    [shelf.table reloadData];
    while (!shelf.ready) {
        @autoreleasepool { [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:.03]]; }
    }
    shelf.view.userInteractionEnabled=NO;
    shelf.note.text=@"Préparation…";
    [self tick];
}
+ (void)tick {
    @autoreleasepool { [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:.006]]; }
}
+ (void)finish {
    shelf.panel.hidden=YES;
    shelf.panel.rootViewController=nil;
    shelf.panel=nil;
    shelf=nil;
}
- (UIButton *)button:(NSString *)title action:(SEL)action {
    UIButton *b=[UIButton buttonWithType:UIButtonTypeSystem];
    [b setTitle:title forState:UIControlStateNormal];
    [b setTitleColor:ink() forState:UIControlStateNormal];
    [b setTitleColor:UIColor.lightGrayColor forState:UIControlStateDisabled];
    b.titleLabel.font=[UIFont boldSystemFontOfSize:16];
    b.backgroundColor=rose();
    b.layer.cornerRadius=13;
    [b.heightAnchor constraintEqualToConstant:46].active=YES;
    [b addTarget:self action:action forControlEvents:UIControlEventTouchUpInside];
    return b;
}
- (void)viewDidLoad {
    [super viewDidLoad];
    self.overrideUserInterfaceStyle=UIUserInterfaceStyleDark;
    self.view.backgroundColor=ink();
    UIImageView *logo=[[UIImageView alloc] initWithImage:[UIImage imageWithContentsOfFile:[NSBundle.mainBundle pathForResource:@"logo" ofType:@"png" inDirectory:@"base"]]];
    logo.contentMode=UIViewContentModeScaleAspectFit;
    [logo.heightAnchor constraintEqualToConstant:66].active=YES;
    UILabel *title=[UILabel new];
    title.text=@"DokiShelf";
    title.textAlignment=NSTextAlignmentCenter;
    title.font=[UIFont boldSystemFontOfSize:28];
    self.baseButton=[self button:@"Importer DDLC" action:@selector(pickBase)];
    self.modButton=[self button:@"+   Ajouter un mod" action:@selector(pickMod)];
    self.baseButton.backgroundColor=[UIColor colorWithWhite:.22 alpha:1];
    [self.baseButton setTitleColor:UIColor.whiteColor forState:UIControlStateNormal];
    UIStackView *rail=[[UIStackView alloc] initWithArrangedSubviews:@[logo,title,self.baseButton,self.modButton]];
    rail.axis=UILayoutConstraintAxisVertical;
    rail.spacing=10;
    rail.translatesAutoresizingMaskIntoConstraints=NO;
    [self.view addSubview:rail];
    UILabel *heading=[UILabel new];
    heading.text=@"Bibliothèque";
    heading.font=[UIFont boldSystemFontOfSize:26];
    self.note=[UILabel new];
    self.note.textColor=rose();
    self.note.numberOfLines=3;
    self.note.font=[UIFont systemFontOfSize:14];
    self.table=[[UITableView alloc] initWithFrame:CGRectZero style:UITableViewStylePlain];
    self.table.backgroundColor=UIColor.clearColor;
    self.table.rowHeight=63;
    self.table.dataSource=self;
    self.table.delegate=self;
    UIStackView *body=[[UIStackView alloc] initWithArrangedSubviews:@[heading,self.note,self.table]];
    body.axis=UILayoutConstraintAxisVertical;
    body.spacing=12;
    body.translatesAutoresizingMaskIntoConstraints=NO;
    [self.view addSubview:body];
    UILayoutGuide *g=self.view.safeAreaLayoutGuide;
    [NSLayoutConstraint activateConstraints:@[
        [rail.leftAnchor constraintEqualToAnchor:g.leftAnchor constant:16],
        [rail.widthAnchor constraintEqualToConstant:192],
        [rail.centerYAnchor constraintEqualToAnchor:g.centerYAnchor],
        [body.leftAnchor constraintEqualToAnchor:rail.rightAnchor constant:32],
        [body.rightAnchor constraintEqualToAnchor:g.rightAnchor constant:-16],
        [body.topAnchor constraintEqualToAnchor:g.topAnchor constant:24],
        [body.bottomAnchor constraintEqualToAnchor:g.bottomAnchor constant:-12]
    ]];
}
- (NSInteger)tableView:(UITableView *)table numberOfRowsInSection:(NSInteger)section {return self.items.count;}
- (UITableViewCell *)tableView:(UITableView *)table cellForRowAtIndexPath:(NSIndexPath *)index {
    UITableViewCell *cell=[table dequeueReusableCellWithIdentifier:@"game"];
    if(!cell) cell=[[UITableViewCell alloc] initWithStyle:UITableViewCellStyleSubtitle reuseIdentifier:@"game"];
    cell.textLabel.text=self.items[index.row][@"name"];
    cell.detailTextLabel.text=@"Ren’Py 7    ·    Jouer";
    cell.detailTextLabel.textColor=rose();
    cell.imageView.image=[UIImage systemImageNamed:@"play.circle.fill"];
    cell.tintColor=rose();
    cell.backgroundColor=UIColor.clearColor;
    return cell;
}
- (void)submit:(NSDictionary *)action {
    NSData *data=[NSJSONSerialization dataWithJSONObject:action options:0 error:nil];
    if([data writeToFile:DSPath(@"action.json") atomically:YES]) self.ready=YES;
    else self.note.text=@"Impossible d’écrire dans le stockage local.";
}
- (void)tableView:(UITableView *)table didSelectRowAtIndexPath:(NSIndexPath *)index {
    [table deselectRowAtIndexPath:index animated:YES];
    [self submit:@{@"play":self.items[index.row][@"id"]}];
}
- (void)pickBase { [self pick:@"base"]; }
- (void)pickMod {
    UIAlertController *a=[UIAlertController alertControllerWithTitle:@"Importer un ZIP Ren’Py 7" message:@"Le mod exécutera du code dans l’app et pourra modifier les parties locales. Choisis uniquement un fichier de confiance." preferredStyle:UIAlertControllerStyleAlert];
    [a addAction:[UIAlertAction actionWithTitle:@"Annuler" style:UIAlertActionStyleCancel handler:nil]];
    [a addAction:[UIAlertAction actionWithTitle:@"Choisir le ZIP" style:UIAlertActionStyleDefault handler:^(UIAlertAction *action){[self pick:@"mod"];}]];
    [self presentViewController:a animated:YES completion:nil];
}
- (void)pick:(NSString *)kind {
    self.kind=kind;
    UIDocumentPickerViewController *p=[[UIDocumentPickerViewController alloc] initWithDocumentTypes:@[@"public.zip-archive",@"com.pkware.zip-archive"] inMode:UIDocumentPickerModeImport];
    p.delegate=self;
    [self presentViewController:p animated:YES completion:nil];
}
- (void)documentPicker:(UIDocumentPickerViewController *)p didPickDocumentsAtURLs:(NSArray<NSURL *> *)urls {
    NSURL *file=urls.firstObject;
    if(file.isFileURL) [self submit:@{@"import":self.kind,@"path":file.path}];
}
@end

