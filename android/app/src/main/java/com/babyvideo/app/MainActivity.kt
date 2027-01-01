package com.babyvideo.app

import android.app.Activity
import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.platform.LocalContext
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.viewmodel.compose.viewModel
import com.babyvideo.app.ui.BabyTheme
import com.babyvideo.app.ui.CategoriesScreen
import com.babyvideo.app.ui.CategoryScreen
import com.babyvideo.app.ui.CollectionScreen
import com.babyvideo.app.ui.EndScreen
import com.babyvideo.app.ui.FavoritesScreen
import com.babyvideo.app.ui.HomeScreen
import com.babyvideo.app.ui.LoadingScreen
import com.babyvideo.app.ui.ParentPinScreen
import com.babyvideo.app.ui.PlayerScreen
import com.babyvideo.app.ui.SettingsScreen
import com.babyvideo.app.ui.SetupScreen
import com.babyvideo.app.ui.UpdateDialog

sealed interface Screen {
    data object Home : Screen
    data object Categories : Screen
    data class Category(val id: String) : Screen
    data object Favorites : Screen
    data object ParentPin : Screen
    data object Settings : Screen
    data object Birthday : Screen
    data class CollectionDetail(val id: String) : Screen
    data class Player(val episodeId: String) : Screen
    data class End(val type: String) : Screen
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            BabyTheme {
                val vm: BabyViewModel = viewModel()
                AppRoot(vm)
            }
        }
    }
}

private fun backTarget(vm: BabyViewModel, s: Screen): Screen = when (s) {
    is Screen.Categories -> Screen.Home
    is Screen.Category -> Screen.Home
    is Screen.Favorites -> Screen.Home
    is Screen.Settings -> Screen.Home
    is Screen.Birthday -> Screen.Settings
    is Screen.CollectionDetail -> Screen.Home
    is Screen.Player ->
        vm.episodeOf(s.episodeId)?.let { Screen.CollectionDetail(it.collectionId) } ?: Screen.Home
    is Screen.End -> Screen.Home
    else -> Screen.Home
}

@Composable
fun AppRoot(vm: BabyViewModel) {
    var screen by remember { mutableStateOf<Screen>(Screen.Home) }

    // 播放页开启重力感应横竖屏；平板（最小宽度 ≥ 600dp）其余页面也跟随设备自动旋转；
    // 手机其余页面固定竖屏（Manifest 默认 portrait）
    val activity = LocalContext.current as? Activity
    val isPlayer = screen is Screen.Player
    val isTablet = (activity?.resources?.configuration?.smallestScreenWidthDp ?: 0) >= 600
    DisposableEffect(isPlayer, isTablet) {
        activity?.requestedOrientation = when {
            isPlayer || isTablet -> ActivityInfo.SCREEN_ORIENTATION_SENSOR
            else -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        }
        onDispose { }
    }

    // 回到前台时检查是否跨天（跨零点后重新拉取，今日用量清零）
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val obs = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                vm.refreshIfDayChanged()
                vm.resetUpdateCheck()
                vm.checkForUpdate()
            }
        }
        lifecycleOwner.lifecycle.addObserver(obs)
        onDispose { lifecycleOwner.lifecycle.removeObserver(obs) }
    }

    val data = vm.data
    val err = vm.error

    when {
        data == null && vm.loading -> LoadingScreen()
        data == null -> SetupScreen(vm, offline = err, onRetry = { vm.refresh() })
        !vm.configured -> SetupScreen(vm, offline = null, onRetry = { vm.refresh() })
        else -> {
            BackHandler(enabled = screen !is Screen.Home) {
                screen = backTarget(vm, screen)
            }
            when (val s = screen) {
                is Screen.Home -> HomeScreen(
                    vm = vm,
                    onOpenParent = { screen = Screen.ParentPin },
                    onOpenCategory = { id ->
                        screen = if (id == "favorites") Screen.Favorites else Screen.Category(id)
                    },
                    onOpenFavorites = { screen = Screen.Favorites },
                    onOpenCollection = { id -> screen = Screen.CollectionDetail(id) },
                    onOpenPlayer = { id -> screen = Screen.Player(id) },
                    onEnd = { type -> screen = Screen.End(type) },
                )

                is Screen.Categories -> CategoriesScreen(
                    onBack = { screen = Screen.Home },
                    onOpenCategory = { id -> screen = Screen.Category(id) },
                    onOpenFavorites = { screen = Screen.Favorites },
                    onOpenParent = { screen = Screen.ParentPin },
                )

                is Screen.Category -> CategoryScreen(
                    vm = vm,
                    categoryId = s.id,
                    onBack = { screen = Screen.Categories },
                    onOpenCollection = { id -> screen = Screen.CollectionDetail(id) },
                    onEnd = { type -> screen = Screen.End(type) },
                    onOpenParent = { screen = Screen.ParentPin },
                )

                is Screen.Favorites -> FavoritesScreen(
                    vm = vm,
                    onBack = { screen = Screen.Home },
                    onOpenCollection = { id -> screen = Screen.CollectionDetail(id) },
                    onEnd = { type -> screen = Screen.End(type) },
                    onOpenParent = { screen = Screen.ParentPin },
                )

                is Screen.ParentPin -> ParentPinScreen(
                    vm = vm,
                    onBack = { screen = Screen.Home },
                    onEnterSettings = { screen = Screen.Settings },
                )

                is Screen.Settings -> SettingsScreen(
                    vm = vm,
                    onBack = { screen = Screen.Home },
                    onOpenCollection = { id -> screen = Screen.CollectionDetail(id) },
                    onOpenBirthday = { screen = Screen.Birthday },
                )

                is Screen.Birthday -> SetupScreen(
                    vm = vm,
                    offline = null,
                    onRetry = {},
                    editing = true,
                    initialBirthday = vm.settings?.birthday ?: "",
                    onSaved = { screen = Screen.Settings },
                    onHome = { screen = Screen.Home },
                )

                is Screen.CollectionDetail -> CollectionScreen(
                    vm = vm,
                    collectionId = s.id,
                    onBack = { screen = Screen.Home },
                    onPlay = { eid -> screen = Screen.Player(eid) },
                    onEnd = { type -> screen = Screen.End(type) },
                    onOpenParent = { screen = Screen.ParentPin },
                )

                is Screen.Player -> key(s.episodeId) {
                    PlayerScreen(
                        vm = vm,
                        episodeId = s.episodeId,
                        onBack = { screen = backTarget(vm, s) },
                        onSwitch = { eid -> screen = Screen.Player(eid) },
                        onEnd = { type -> screen = Screen.End(type) },
                    )
                }

                is Screen.End -> EndScreen(vm, s.type, onHome = { screen = Screen.Home })
            }
            // 检测到新版本时弹出更新窗口（强制更新不可关闭）
            val update = vm.updateInfo
            if (update != null) {
                UpdateDialog(vm, update)
            }
        }
    }
}
